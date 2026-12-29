import React, { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, useMap } from "react-leaflet";
import L from "leaflet";
import type { VehiclePositionDTO } from "../../types/transit";
import { formatRelativeAge } from "../../utils/format";

export interface RouteStopPoint {
  stopId: string;
  stopName: string;
  stopSequence: number;
  lat: number;
  lon: number;
  arrival: string | null;
  departure: string | null;
}

const DEFAULT_CENTER: [number, number] = [16.5062, 80.648]; // Vijayawada, AP

function createBusIcon(isLive: boolean, selected: boolean, bearing?: number | null) {
  const color = selected ? "#c81e1e" : isLive ? "#1d5bd6" : "#d97706";
  const ring = selected ? "0 0 0 6px rgba(200,30,30,0.22)" : isLive ? "0 0 0 4px rgba(29,91,214,0.18)" : "none";
  const rotation = typeof bearing === "number" ? `transform: rotate(${bearing}deg);` : "";
  return L.divIcon({
    className: "apsrtc-bus-marker",
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="width:34px;height:34px;border-radius:50%;background:${color};border:2.5px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.28),${ring};display:flex;align-items:center;justify-content:center;color:#fff;font-size:14px;font-weight:700;${rotation}">▲</div>`,
  });
}

function MapAutoFocus({
  selectedVehicle,
  shape,
  stops,
}: {
  selectedVehicle: VehiclePositionDTO | null;
  shape: Array<[number, number]>;
  stops: RouteStopPoint[];
}) {
  const map = useMap();

  useEffect(() => {
    if (selectedVehicle) {
      map.flyTo([selectedVehicle.lat, selectedVehicle.lon], Math.max(map.getZoom(), 11), {
        duration: 0.8,
      });
    } else if (shape.length > 1) {
      map.fitBounds(L.latLngBounds(shape), { padding: [40, 40] });
    } else if (stops.length > 1) {
      map.fitBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lon] as [number, number])), {
        padding: [40, 40],
      });
    }
  }, [selectedVehicle?.vehicleId, shape.length, stops.length, map]);

  return null;
}

export function TrackingMap({
  vehicles,
  selectedVehicle,
  onSelectVehicle,
  stops,
  shape,
}: {
  vehicles: VehiclePositionDTO[];
  selectedVehicle: VehiclePositionDTO | null;
  onSelectVehicle: (v: VehiclePositionDTO) => void;
  stops: RouteStopPoint[];
  shape: Array<[number, number]>;
}) {
  const polylineCoords: Array<[number, number]> =
    shape.length > 1 ? shape : stops.map((s) => [s.lat, s.lon]);

  return (
    <MapContainer
      center={DEFAULT_CENTER}
      zoom={7}
      scrollWheelZoom
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapAutoFocus selectedVehicle={selectedVehicle} shape={shape} stops={stops} />

      {/* Route Polyline */}
      {polylineCoords.length > 1 && (
        <Polyline
          positions={polylineCoords}
          pathOptions={{ color: "#1d5bd6", weight: 4, opacity: 0.85 }}
        />
      )}

      {/* Stops along selected route/trip */}
      {stops.map((s, idx) => {
        const isStart = idx === 0;
        const isEnd = idx === stops.length - 1;
        return (
          <CircleMarker
            key={`${s.stopId}-${s.stopSequence}`}
            center={[s.lat, s.lon]}
            radius={isStart || isEnd ? 8 : 5}
            pathOptions={{
              color: "#fff",
              weight: 2,
              fillColor: isStart ? "#1d5bd6" : isEnd ? "#059669" : "#475569",
              fillOpacity: 1,
            }}
          >
            <Popup>
              <div className="text-xs">
                <div className="font-bold text-slate-900">{s.stopName}</div>
                <div className="text-slate-600">
                  {isStart ? "Origin stop" : isEnd ? "Destination stop" : `Stop #${s.stopSequence}`}
                </div>
                {(s.departure || s.arrival) && (
                  <div className="mt-1 font-medium text-blue-700">
                    Scheduled: {s.departure ?? s.arrival}
                  </div>
                )}
              </div>
            </Popup>
          </CircleMarker>
        );
      })}

      {/* Live / Last-known GPS Bus Markers */}
      {vehicles.map((v) => (
        <Marker
          key={v.vehicleId}
          position={[v.lat, v.lon]}
          icon={createBusIcon(v.freshness === "LIVE", selectedVehicle?.vehicleId === v.vehicleId, v.bearing)}
          eventHandlers={{ click: () => onSelectVehicle(v) }}
        >
          <Popup>
            <div className="min-w-[180px] text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#0a2240]">{v.vehicleLabel ?? v.vehicleId}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    v.freshness === "LIVE"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {v.freshness}
                </span>
              </div>
              {v.routeName && <div className="mt-1 font-medium text-slate-800">{v.routeName}</div>}
              {v.nextStopName && <div className="text-slate-600">Next: {v.nextStopName}</div>}
              {typeof v.speed === "number" && <div className="text-slate-600">Speed: {v.speed} km/h</div>}
              <div className="mt-1 text-[11px] text-slate-500">
                Updated {formatRelativeAge(v.feedTimestamp)}
              </div>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
