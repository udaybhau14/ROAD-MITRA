import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Radio,
  Search,
  RefreshCw,
  AlertTriangle,
  Clock,
  MapPin,
  Gauge,
  Navigation,
} from "lucide-react";
import { api } from "../services/api";
import { getTrackingSocket, type TrackingSocketPayload } from "../services/socket";
import type { FeedStatusDTO, VehiclePositionDTO } from "../types/transit";
import { formatRelativeAge, formatTimeStamp } from "../utils/format";
import { TrackingMap, type RouteStopPoint } from "../components/tracking/TrackingMap";
import { StatusBadge } from "../components/common/StatusBadge";

export function LiveTrackingPage() {
  const [searchParams] = useSearchParams();
  const initialTripId = searchParams.get("tripId") ?? "";
  const initialVehicleId = searchParams.get("vehicleId") ?? "";

  const [search, setSearch] = useState(initialVehicleId || initialTripId);
  const [vehicles, setVehicles] = useState<VehiclePositionDTO[]>([]);
  const [feedStatus, setFeedStatus] = useState<FeedStatusDTO | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<VehiclePositionDTO | null>(null);
  const [routeStops, setRouteStops] = useState<RouteStopPoint[]>([]);
  const [routeShape, setRouteShape] = useState<Array<[number, number]>>([]);

  const { data, isFetching, refetch } = useQuery({
    queryKey: ["tracking-vehicles"],
    queryFn: () => api.trackingVehicles({ limit: 400 }),
    refetchInterval: 20000,
  });

  useEffect(() => {
    if (data) {
      setVehicles(data.data);
      setFeedStatus(data.feedStatus);
    }
  }, [data]);

  // Real-time WebSocket updates via Socket.IO
  useEffect(() => {
    const socket = getTrackingSocket();
    const handler = (payload: TrackingSocketPayload) => {
      setFeedStatus(payload.status);
      setVehicles(payload.vehicles);
    };
    socket.on("tracking:update", handler);
    return () => {
      socket.off("tracking:update", handler);
    };
  }, []);

  // Load route stops/polyline if a trip or vehicle is selected
  useEffect(() => {
    const targetId = selectedVehicle?.tripId || selectedVehicle?.vehicleId || initialTripId;
    if (!targetId) {
      setRouteStops([]);
      setRouteShape([]);
      return;
    }
    api
      .busDetail(targetId)
      .then((res) => {
        setRouteStops(res.data.stops);
        setRouteShape(res.data.shape);
        if (!selectedVehicle && res.data.vehicle) {
          setSelectedVehicle(res.data.vehicle);
        }
      })
      .catch(() => {});
  }, [selectedVehicle?.vehicleId, selectedVehicle?.tripId, initialTripId]);

  const filteredVehicles = vehicles.filter((v) => {
    const q = search.trim().toUpperCase();
    if (!q) return true;
    return (
      v.vehicleId.toUpperCase().includes(q) ||
      (v.vehicleLabel ?? "").toUpperCase().includes(q) ||
      (v.tripId ?? "").toUpperCase().includes(q) ||
      (v.routeName ?? "").toUpperCase().includes(q) ||
      (v.nextStopName ?? "").toUpperCase().includes(q)
    );
  });

  const isUnavailable = !feedStatus || feedStatus.status === "UNAVAILABLE";

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col lg:h-[calc(100dvh-4rem)] lg:flex-row">
      {/* Left Sidebar Panel */}
      <div className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white lg:w-[370px] lg:border-r lg:border-b-0">
        <div className="border-b border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio
                className={`h-4 w-4 ${
                  feedStatus?.status === "LIVE" ? "text-emerald-600 animate-pulse" : "text-amber-600"
                }`}
              />
              <h1 className="text-base font-bold text-[#0a2240]">Live Bus Tracking</h1>
            </div>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
              title="Refresh feed"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-xs">
            <StatusBadge freshness={feedStatus?.status ?? "UNAVAILABLE"} />
            <span className="text-slate-500">
              {feedStatus?.feedTimestamp
                ? `Updated ${formatRelativeAge(feedStatus.feedTimestamp)}`
                : "No feed timestamp"}
            </span>
          </div>

          {/* Search */}
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bus ID, route, or stop..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>
        </div>

        {/* Feed Unavailable Warning */}
        {isUnavailable && (
          <div className="m-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              Live tracking temporarily unavailable.
            </div>
            <p className="mt-1 text-amber-800">
              {feedStatus?.error ??
                "The GTFS-Realtime GPS feed is not currently reachable. Static timetable schedules remain available in Plan Journey and Timetable. No simulated GPS coordinates are displayed."}
            </p>
          </div>
        )}

        {/* Selected Bus Detail */}
        {selectedVehicle && (
          <div className="border-b border-blue-100 bg-blue-50/70 p-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-[#0a2240]">
                  {selectedVehicle.vehicleLabel ?? selectedVehicle.vehicleId}
                </div>
                <div className="text-slate-600">{selectedVehicle.routeName ?? selectedVehicle.tripId ?? "Unmatched trip"}</div>
              </div>
              <StatusBadge freshness={selectedVehicle.freshness} />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-white p-2 shadow-sm">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <MapPin className="h-3 w-3 text-blue-600" /> Next Station
                </div>
                <div className="mt-0.5 truncate font-semibold text-slate-900">
                  {selectedVehicle.nextStopName ?? "Unavailable"}
                </div>
              </div>
              <div className="rounded-lg bg-white p-2 shadow-sm">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Clock className="h-3 w-3 text-emerald-600" /> ETA Next Stop
                </div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {typeof selectedVehicle.etaNextStopMinutes === "number"
                    ? `~${selectedVehicle.etaNextStopMinutes} min`
                    : "Unavailable"}
                </div>
              </div>
              <div className="rounded-lg bg-white p-2 shadow-sm">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Gauge className="h-3 w-3 text-slate-500" /> Speed
                </div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {typeof selectedVehicle.speed === "number" ? `${selectedVehicle.speed} km/h` : "—"}
                </div>
              </div>
              <div className="rounded-lg bg-white p-2 shadow-sm">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Navigation className="h-3 w-3 text-slate-500" /> Last Update
                </div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {formatTimeStamp(selectedVehicle.feedTimestamp)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Vehicle List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filteredVehicles.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {isUnavailable
                ? "Waiting for live GPS positions from GTFS-Realtime feed."
                : "No vehicles match your search."}
            </div>
          ) : (
            filteredVehicles.map((v) => (
              <button
                key={v.vehicleId}
                type="button"
                onClick={() => setSelectedVehicle(v)}
                className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                  selectedVehicle?.vehicleId === v.vehicleId
                    ? "border-blue-500 bg-blue-50 shadow-sm"
                    : "border-slate-200 bg-white hover:border-blue-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{v.vehicleLabel ?? v.vehicleId}</span>
                  <StatusBadge freshness={v.freshness} className="text-[10px]" />
                </div>
                <div className="mt-1 truncate text-slate-600">{v.routeName ?? v.destinationName ?? "APSRTC Service"}</div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="truncate">{v.nextStopName ? `Next: ${v.nextStopName}` : "In transit"}</span>
                  <span>{formatRelativeAge(v.feedTimestamp)}</span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right Full-Height Map */}
      <div className="relative h-[58vh] min-h-[360px] flex-1 lg:h-auto">
        <TrackingMap
          vehicles={filteredVehicles}
          selectedVehicle={selectedVehicle}
          onSelectVehicle={setSelectedVehicle}
          stops={routeStops}
          shape={routeShape}
        />

        {/* Map Legend */}
        <div className="glass-card absolute bottom-3 left-3 z-[400] max-w-[calc(100%-1.5rem)] rounded-xl px-3 py-2 text-[10px] shadow-lg sm:bottom-4 sm:left-4 sm:px-3.5 sm:py-2.5 sm:text-[11px]">
          <div className="font-bold text-slate-800">Map Legend</div>
          <div className="mt-1.5 space-y-1 text-slate-600">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#1d5bd6] ring-2 ring-white" /> Live GPS Bus
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#d97706] ring-2 ring-white" /> Last Known GPS
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#c81e1e] ring-2 ring-white" /> Selected Bus
            </div>
            <div className="flex items-center gap-2">
              <span className="h-0.5 w-3 bg-[#1d5bd6]" /> Route Polyline
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
