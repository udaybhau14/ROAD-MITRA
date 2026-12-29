import React, { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Bus,
  Clock,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  AlertCircle,
} from "lucide-react";
import {
  api,
  type VizagPlanDirectDTO,
  type VizagPlanTransferDTO,
  type VizagRouteDetailDTO,
  type VizagRouteSummaryDTO,
  type VizagStationDTO,
} from "../api";
import { RoadMitraMap } from "../components/RoadMitraMap";

type TabKey = "routes" | "planner" | "stations" | "timetables";

export function VizagPage() {
  const [tab, setTab] = useState<TabKey>("routes");
  const [overview, setOverview] = useState<{
    total_stations: number;
    major_hubs: number;
    total_routes: number;
    reference_routes: number;
  } | null>(null);

  // Routes state
  const [routeSearch, setRouteSearch] = useState("");
  const [routes, setRoutes] = useState<VizagRouteSummaryDTO[]>([]);
  const [selectedNum, setSelectedNum] = useState("38Y");
  const [direction, setDirection] = useState<"forward" | "return">("forward");
  const [routeDetail, setRouteDetail] = useState<VizagRouteDetailDTO | null>(null);

  // Planner state
  const [planFrom, setPlanFrom] = useState("Duvvada Railway Station");
  const [planTo, setPlanTo] = useState("RTC Complex");
  const [directResults, setDirectResults] = useState<VizagPlanDirectDTO[]>([]);
  const [transferResults, setTransferResults] = useState<VizagPlanTransferDTO[]>([]);
  const [planMsg, setPlanMsg] = useState<string | null>(null);

  // Stations state
  const [stationSearch, setStationSearch] = useState("");
  const [stations, setStations] = useState<VizagStationDTO[]>([]);
  const [hubsOnly, setHubsOnly] = useState(false);
  const [passengerLoc, setPassengerLoc] = useState<{ lat: number; lon: number } | null>(null);

  // Timetable state
  const [ttData, setTtData] = useState<{
    route_number: string;
    route_name: string;
    first_departure: string;
    last_departure: string;
    frequency_minutes: string;
    weekday_weekend_note: string;
    gtfs_cross_reference: Array<{ id: string; longName: string; category: string }>;
  } | null>(null);

  useEffect(() => {
    api.vizagOverview().then(setOverview).catch(() => {});
  }, []);

  useEffect(() => {
    api.vizagRoutes(routeSearch || undefined).then((r) => setRoutes(r.data)).catch(() => {});
  }, [routeSearch]);

  useEffect(() => {
    api.vizagRouteDetail(selectedNum, direction).then((r) => setRouteDetail(r.data)).catch(() => {});
    api.vizagTimetable(selectedNum).then((t) => setTtData(t)).catch(() => {});
  }, [selectedNum, direction]);

  useEffect(() => {
    if (tab === "stations") {
      api.vizagStations(stationSearch || undefined, hubsOnly).then((r) => setStations(r.data)).catch(() => {});
    }
  }, [tab, stationSearch, hubsOnly]);

  const runPlan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!planFrom.trim() || !planTo.trim()) return;
    const res = await api.vizagPlan(planFrom.trim(), planTo.trim());
    setDirectResults(res.direct_routes);
    setTransferResults(res.transfer_routes);
    setPlanMsg(res.message ?? null);
    if (res.direct_routes[0]) {
      setSelectedNum(res.direct_routes[0].route_number);
      setDirection(res.direct_routes[0].direction === "RETURN" ? "return" : "forward");
    }
  };

  const findNearestVizag = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const loc = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      setPassengerLoc(loc);
      api.vizagNearbyStations(loc.lat, loc.lon, 10).then((r) => setStations(r.data)).catch(() => {});
    });
  };

  const mapStops =
    tab === "planner" && directResults[0]
      ? directResults[0].intermediate_stops.map((s) => ({
          stop_id: s.stop_id,
          stop_name: s.stop_name,
          latitude: s.latitude,
          longitude: s.longitude,
          scheduled_arrival: s.scheduled_arrival,
        }))
      : (routeDetail?.stops ?? []).map((s) => ({
          stop_id: s.stop_id,
          stop_name: s.stop_name,
          latitude: s.latitude,
          longitude: s.longitude,
          scheduled_arrival: s.scheduled_arrival,
        }));

  return (
    <div className="flex flex-col lg:h-[calc(100vh-6rem)] lg:flex-row">
      {/* Clean, open map-focused sidebar */}
      <div className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white lg:w-[400px] xl:w-[440px] lg:border-r lg:border-b-0">
        {/* Compact Header */}
        <div className="border-b border-slate-200 px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-base font-extrabold text-slate-900">Visakhapatnam Bus Network</h1>
              <p className="text-[11px] text-slate-500">
                {overview ? `${overview.total_routes} bus numbers • ${overview.total_stations} stations • ${overview.major_hubs} hubs` : "Loading network..."}
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
              VIZAG
            </span>
          </div>

          {/* Open Segmented Tabs */}
          <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 text-[11px] font-semibold">
            {(
              [
                ["routes", "Routes"],
                ["planner", "Planner"],
                ["stations", "Stations"],
                ["timetables", "Timetable"],
              ] as Array<[TabKey, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-lg py-1.5 transition ${
                  tab === k ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === "routes" && (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={routeSearch}
                  onChange={(e) => setRouteSearch(e.target.value)}
                  placeholder="Search bus no. (38Y, 10K, 6H, 222V...) or stop"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              {/* Bus Number Chips */}
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pb-1">
                {routes.map((r) => (
                  <button
                    key={r.route_number}
                    type="button"
                    onClick={() => {
                      setSelectedNum(r.route_number);
                      setDirection("forward");
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                      selectedNum === r.route_number
                        ? "border-blue-700 bg-blue-700 text-white"
                        : r.verification_status === "REFERENCE_ROUTE"
                          ? "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100"
                          : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                    }`}
                  >
                    {r.route_number}
                  </button>
                ))}
              </div>

              {/* Active Route Details + Full Stop Sequence */}
              {routeDetail && (
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-blue-700 px-2 py-0.5 text-xs font-extrabold text-white">
                          {routeDetail.route_number}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">{routeDetail.service_type}</span>
                      </div>
                      <h2 className="mt-1 text-sm font-bold text-slate-900">{routeDetail.route_name}</h2>
                      <p className="text-[11px] text-slate-500">
                        {routeDetail.total_stops} stops • ~{routeDetail.total_distance_km} km • ~{routeDetail.estimated_duration_min} min
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDirection((d) => (d === "forward" ? "return" : "forward"))}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <ArrowLeftRight className="h-3 w-3" /> Reverse
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {routeDetail.verification_status === "REFERENCE_ROUTE"
                        ? "Reference stop sequence • Schedule not verified"
                        : "Cataloged route • Verify stops & schedule"}
                    </span>
                  </div>

                  {/* Ordered Stop Timeline */}
                  <div className="relative ml-2.5 border-l-2 border-blue-200 pl-5">
                    {routeDetail.stops.map((st) => (
                      <div key={st.stop_id} className="relative pb-3.5 last:pb-0">
                        <span
                          className={`absolute -left-[25px] top-1 h-3 w-3 rounded-full border-2 border-white ${
                            st.is_interchange ? "bg-blue-700" : "bg-slate-400"
                          }`}
                        />
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <div>
                            <div className="font-semibold text-slate-900">
                              {st.stop_sequence}. {st.stop_name}
                            </div>
                            {st.landmarks.length > 0 && (
                              <div className="text-[10px] text-slate-500">{st.landmarks.slice(0, 2).join(" • ")}</div>
                            )}
                            {st.connecting_routes.length > 0 && (
                              <div className="mt-0.5 text-[10px] text-blue-600">
                                Connects: {st.connecting_routes.slice(0, 6).join(", ")}
                              </div>
                            )}
                          </div>
                          {st.leg_distance_km > 0 && (
                            <span className="shrink-0 text-[10px] text-slate-400">{st.leg_distance_km} km</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === "planner" && (
            <div className="space-y-4">
              <form onSubmit={runPlan} className="space-y-2.5">
                <input
                  value={planFrom}
                  onChange={(e) => setPlanFrom(e.target.value)}
                  placeholder="From (station or landmark e.g. Duvvada, Airport)"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
                />
                <input
                  value={planTo}
                  onChange={(e) => setPlanTo(e.target.value)}
                  placeholder="To (e.g. RTC Complex, RK Beach, Simhachalam)"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-700 text-xs font-bold text-white hover:bg-blue-800"
                  >
                    <Navigation className="h-3.5 w-3.5" /> Find Direct &amp; Transfers
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const t = planFrom;
                      setPlanFrom(planTo);
                      setPlanTo(t);
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {[
                  ["Duvvada Railway Station", "RTC Complex"],
                  ["Railway Station", "Kailasagiri"],
                  ["Old Head Post Office", "Simhachalam Hill"],
                  ["Airport", "RK Beach"],
                ].map(([f, t]) => (
                  <button
                    key={`${f}-${t}`}
                    type="button"
                    onClick={() => {
                      setPlanFrom(f);
                      setPlanTo(t);
                      api.vizagPlan(f, t).then((res) => {
                        setDirectResults(res.direct_routes);
                        setTransferResults(res.transfer_routes);
                        setPlanMsg(res.message ?? null);
                      });
                    }}
                    className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                  >
                    {f} → {t}
                  </button>
                ))}
              </div>

              {planMsg && <p className="text-xs text-slate-500">{planMsg}</p>}

              {directResults.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase text-slate-500">Direct Buses ({directResults.length})</div>
                  {directResults.map((d) => (
                    <button
                      key={`${d.route_number}-${d.direction}`}
                      type="button"
                      onClick={() => {
                        setSelectedNum(d.route_number);
                        setDirection(d.direction === "RETURN" ? "return" : "forward");
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs hover:border-blue-400"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-blue-700">
                          <Bus className="h-3.5 w-3.5" /> Bus {d.route_number}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-600">
                          {d.stops_count} stops • ~{d.estimated_duration_min}m • {d.distance_km} km
                        </span>
                      </div>
                      <div className="mt-1 text-slate-700">
                        {d.boarding_stop} → {d.alighting_stop}
                      </div>
                      <div className="mt-1 text-[10px] text-amber-700">Next departure: {d.next_scheduled_departure}</div>
                    </button>
                  ))}
                </div>
              )}

              {transferResults.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="text-xs font-bold uppercase text-slate-500">1-Transfer Alternatives</div>
                  {transferResults.map((t, i) => (
                    <div key={i} className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs">
                      <div className="font-bold text-indigo-900">
                        Bus {t.first_bus} → change at {t.interchange_station} → Bus {t.second_bus}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-500">{t.schedule_status}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "stations" && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  value={stationSearch}
                  onChange={(e) => setStationSearch(e.target.value)}
                  placeholder="Search station or landmark..."
                  className="h-9 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={findNearestVizag}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-blue-700 px-3 text-[11px] font-bold text-white"
                  title="Find nearest station"
                >
                  <LocateFixed className="h-3.5 w-3.5" /> Near Me
                </button>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" checked={hubsOnly} onChange={(e) => setHubsOnly(e.target.checked)} />
                Major transit hubs only
              </label>

              <div className="space-y-2">
                {stations.map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          <MapPin className="h-3.5 w-3.5 text-blue-600" /> {s.name}
                          {s.is_hub && (
                            <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-bold text-blue-700">HUB</span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">{s.landmarks.join(" • ")}</div>
                      </div>
                      <a
                        href={`https://www.openstreetmap.org/directions?to=${s.lat}%2C${s.lon}`}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 text-blue-600 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    {typeof s.walking_minutes === "number" && (
                      <div className="mt-1 text-[10px] font-semibold text-emerald-700">
                        {s.walking_distance_km} km walk (~{s.walking_minutes} min)
                      </div>
                    )}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {s.connecting_routes.slice(0, 8).map((rn) => (
                        <button
                          key={rn}
                          type="button"
                          onClick={() => {
                            setSelectedNum(rn);
                            setTab("routes");
                          }}
                          className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-blue-700 ring-1 ring-slate-200 hover:bg-blue-50"
                        >
                          {rn}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "timetables" && ttData && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Clock className="h-4 w-4 text-blue-600" /> Bus {ttData.route_number} Timetable
                </div>
                <select
                  value={selectedNum}
                  onChange={(e) => setSelectedNum(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-bold"
                >
                  {routes.map((r) => (
                    <option key={r.route_number} value={r.route_number}>
                      {r.route_number}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <div className="font-bold">{ttData.route_name}</div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                  <div>First departure: <strong>{ttData.first_departure}</strong></div>
                  <div>Last departure: <strong>{ttData.last_departure}</strong></div>
                  <div className="col-span-2">Frequency: <strong>{ttData.frequency_minutes}</strong></div>
                </div>
                <p className="mt-2 text-[11px]">{ttData.weekday_weekend_note}</p>
              </div>

              {ttData.gtfs_cross_reference.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-bold text-slate-700">Live APSRTC GTFS Cross-Reference (Port 4000)</div>
                  {ttData.gtfs_cross_reference.map((g) => (
                    <div key={g.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <div className="font-semibold text-slate-900">{g.longName}</div>
                      <div className="text-[10px] text-slate-500">{g.category} • GTFS ID: {g.id}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Full-Height Interactive Map */}
      <div className="relative h-[55vh] min-h-[340px] flex-1 lg:h-auto lg:min-h-[420px]">
        <RoadMitraMap
          stops={mapStops}
          passengerLocation={passengerLoc}
          busName={`Visakhapatnam Bus ${selectedNum}`}
        />
        <div className="absolute bottom-3 left-3 right-3 z-[400] rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-[11px] shadow-md backdrop-blur sm:right-auto sm:max-w-xs">
          <div className="font-bold text-slate-800">Visakhapatnam Route Map</div>
          <div className="text-slate-500">
            Showing Bus <strong>{selectedNum}</strong> ({direction}) • {mapStops.length} stops
          </div>
        </div>
      </div>
    </div>
  );
}
