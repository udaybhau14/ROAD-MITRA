import React, { useEffect, useState } from "react";
import { Bus, Clock, ExternalLink, MapPin, Navigation, Radio, Search, Building2, Home } from "lucide-react";
import { DuvvadaMap, type DuvvadaLiveVehicle, type DuvvadaMapLandmark, type DuvvadaMapStop, type DuvvadaMapVillage } from "../components/DuvvadaMap";

const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";

interface DuvvadaRouteDTO {
  bus_number: string;
  bus_type: string;
  route_name: string;
  origin: string;
  destination: string;
  total_stops: number;
  route_distance_km: number;
  estimated_duration_min: number;
  featured: boolean;
  verification_status: string;
  schedule_status: string;
  source_note: string;
  stops: DuvvadaMapStop[];
}

interface VillageDTO extends DuvvadaMapVillage {
  nearest_stop: string;
  direct_buses: string[];
  connecting: string[];
  landmarks: string[];
  estimated_travel_min: number;
}

interface LandmarkDTO extends DuvvadaMapLandmark {
  walking_minutes: number;
  distance_from_duvvada_km: number;
  routes: string[];
}

type Tab = "routes" | "find" | "villages" | "landmarks" | "timetable" | "live";

export function DuvvadaPage() {
  const [tab, setTab] = useState<Tab>("routes");
  const [routes, setRoutes] = useState<DuvvadaRouteDTO[]>([]);
  const [selectedBus, setSelectedBus] = useState("38Y");
  const [villages, setVillages] = useState<VillageDTO[]>([]);
  const [landmarks, setLandmarks] = useState<LandmarkDTO[]>([]);
  const [live, setLive] = useState<{ tracking_type: string; count: number; data: DuvvadaLiveVehicle[]; message?: string } | null>(null);
  const [tt, setTt] = useState<{ bus_number: string; route_name: string; first_departure: string; last_departure: string; frequency: string; source_note: string; gtfs_cross_reference: Array<{ id: string; longName: string; category: string }> } | null>(null);

  const [originQuery, setOriginQuery] = useState("RTC Complex");
  const [planRes, setPlanRes] = useState<{
    direct_buses: Array<{ bus_number: string; boarding_stop: string; stops_count: number; distance_km: number; estimated_duration_min: number; next_scheduled_departure: string }>;
    connecting_options: Array<{ first_bus: string; route_name: string; suggestion: string }>;
    walking_url: string;
  } | null>(null);
  const [villageFilter, setVillageFilter] = useState("");

  useEffect(() => {
    fetch(`${API}/api/duvvada/routes`).then((r) => r.json()).then((d) => setRoutes(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/duvvada/villages`).then((r) => r.json()).then((d) => setVillages(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/duvvada/landmarks`).then((r) => r.json()).then((d) => setLandmarks(d.data ?? [])).catch(() => {});
  }, []);

  useEffect(() => {
    fetch(`${API}/api/duvvada/timetable/${encodeURIComponent(selectedBus)}`).then((r) => r.json()).then(setTt).catch(() => {});
  }, [selectedBus]);

  useEffect(() => {
    const loadLive = () => fetch(`${API}/api/duvvada/live`).then((r) => r.json()).then(setLive).catch(() => {});
    if (tab === "live") {
      loadLive();
      const t = setInterval(loadLive, 15000);
      return () => clearInterval(t);
    }
  }, [tab]);

  const activeRoute = routes.find((r) => r.bus_number === selectedBus) ?? routes[0] ?? null;

  const runPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originQuery.trim()) return;
    const d = await fetch(`${API}/api/duvvada/plan?origin=${encodeURIComponent(originQuery.trim())}`).then((r) => r.json());
    setPlanRes(d);
    if (d.direct_buses?.[0]) setSelectedBus(d.direct_buses[0].bus_number);
  };

  const filteredVillages = villages.filter((v) =>
    !villageFilter.trim() ? true : v.name.toLowerCase().includes(villageFilter.toLowerCase()),
  );

  return (
    <div className="flex flex-col lg:h-[calc(100vh-6rem)] lg:flex-row">
      {/* Left Sidebar */}
      <div className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white lg:w-[450px] lg:border-r lg:border-b-0">
        <div className="border-b border-slate-200 px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-base font-extrabold text-slate-900">Duvvada Railway Station Hub</h1>
              <p className="text-[11px] text-slate-500">
                {routes.length} routes • {villages.length} villages • {landmarks.length} landmarks
              </p>
            </div>
            <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[10px] font-bold text-red-700">DVV</span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-[11px] font-bold sm:grid-cols-6 sm:text-[10px]">
            {(
              [
                ["routes", "Routes"],
                ["find", "Find"],
                ["villages", "Villages"],
                ["landmarks", "Places"],
                ["timetable", "Times"],
                ["live", "Live"],
              ] as Array<[Tab, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-lg py-1.5 transition ${tab === k ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {tab === "routes" && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {routes.map((r) => (
                  <button
                    key={r.bus_number}
                    type="button"
                    onClick={() => setSelectedBus(r.bus_number)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                      selectedBus === r.bus_number
                        ? "border-blue-700 bg-blue-700 text-white"
                        : r.featured
                          ? "border-purple-200 bg-purple-50 text-purple-800"
                          : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {r.bus_number}
                  </button>
                ))}
              </div>

              {activeRoute && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-blue-700 px-2 py-0.5 text-xs font-extrabold text-white">{activeRoute.bus_number}</span>
                      <span className="text-slate-500">{activeRoute.bus_type}</span>
                      {activeRoute.featured && (
                        <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-700">KEY</span>
                      )}
                    </div>
                    <h2 className="mt-1 text-sm font-bold text-slate-900">{activeRoute.route_name}</h2>
                    <p className="text-[11px] text-slate-500">
                      {activeRoute.total_stops} stops • ~{activeRoute.route_distance_km} km • ~{activeRoute.estimated_duration_min} min
                    </p>
                  </div>

                  {/* Visually Highlighted Intermediate Stop Sequence */}
                  <div className="relative ml-3 border-l-2 border-blue-200 pl-5">
                    {activeRoute.stops.map((st) => {
                      const dotColor =
                        st.role === "START"
                          ? "bg-green-600"
                          : st.role === "DESTINATION"
                            ? "bg-red-600"
                            : st.role === "INTERCHANGE"
                              ? "bg-purple-600"
                              : "bg-blue-600";
                      return (
                        <div key={`${st.stop_id}-${st.stop_sequence}`} className="relative pb-3 last:pb-0">
                          <span className={`absolute -left-[27px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold text-white ${dotColor}`}>
                            {st.stop_sequence}
                          </span>
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="font-semibold text-slate-900">{st.stop_name}</span>
                              {st.role === "INTERCHANGE" && (
                                <span className="ml-1.5 rounded bg-purple-100 px-1 py-0.5 text-[9px] font-bold text-purple-700">
                                  INTERCHANGE
                                </span>
                              )}
                            </div>
                            {typeof st.leg_distance_km === "number" && st.leg_distance_km > 0 && (
                              <span className="text-[10px] text-slate-400">{st.leg_distance_km} km</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === "find" && (
            <div className="space-y-3">
              <form onSubmit={runPlan} className="flex gap-2">
                <input
                  value={originQuery}
                  onChange={(e) => setOriginQuery(e.target.value)}
                  placeholder="Enter origin stop or village..."
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 outline-none focus:border-blue-500"
                />
                <button type="submit" className="inline-flex h-10 items-center gap-1 rounded-xl bg-blue-700 px-3.5 font-bold text-white">
                  <Navigation className="h-3.5 w-3.5" /> Go
                </button>
              </form>
              <div className="flex flex-wrap gap-1">
                {["RTC Complex", "Maddilapalem", "Scindia", "Kurmannapalem", "Simhachalam", "Pendurthi"].map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => {
                      setOriginQuery(o);
                      fetch(`${API}/api/duvvada/plan?origin=${encodeURIComponent(o)}`).then((r) => r.json()).then(setPlanRes);
                    }}
                    className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-blue-50"
                  >
                    {o}
                  </button>
                ))}
              </div>
              {planRes && (
                <div className="space-y-2">
                  <div className="font-bold text-slate-700">Direct Buses to Duvvada ({planRes.direct_buses.length})</div>
                  {planRes.direct_buses.map((b) => (
                    <button
                      key={b.bus_number}
                      type="button"
                      onClick={() => { setSelectedBus(b.bus_number); setTab("routes"); }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-left hover:border-blue-400"
                    >
                      <div className="flex justify-between font-bold text-blue-700">
                        <span className="inline-flex items-center gap-1"><Bus className="h-3.5 w-3.5" /> Bus {b.bus_number}</span>
                        <span>{b.stops_count} stops • ~{b.estimated_duration_min}m</span>
                      </div>
                      <div className="mt-1 text-slate-600">{b.boarding_stop} → Duvvada Railway Station ({b.distance_km} km)</div>
                      <div className="text-[10px] text-amber-700">Departure: {b.next_scheduled_departure}</div>
                    </button>
                  ))}
                  {planRes.connecting_options.map((c, i) => (
                    <div key={i} className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
                      <div className="font-bold text-indigo-900">Connecting via Bus {c.first_bus}</div>
                      <div className="text-slate-600">{c.suggestion}</div>
                    </div>
                  ))}
                  <a href={planRes.walking_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline">
                    Walking directions to Duvvada Railway Station <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          {tab === "villages" && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={villageFilter}
                  onChange={(e) => setVillageFilter(e.target.value)}
                  placeholder="Search nearby village or locality..."
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 outline-none"
                />
              </div>
              {filteredVillages.map((v) => (
                <div key={v.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                      <Home className="h-3.5 w-3.5 text-teal-600" /> {v.name}
                    </span>
                    <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-700">
                      {v.distance_from_duvvada_km} km • ~{v.estimated_travel_min}m
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">Nearest stop: {v.nearest_stop}</div>
                  {v.direct_buses.length > 0 && (
                    <div className="mt-1 text-[11px] font-semibold text-blue-700">Direct: {v.direct_buses.join(", ")}</div>
                  )}
                  {v.connecting.length > 0 && (
                    <div className="mt-0.5 text-[11px] text-amber-700">{v.connecting.join(" • ")}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === "landmarks" && (
            <div className="space-y-2">
              {landmarks.map((lm) => (
                <div key={lm.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                      <Building2 className="h-3.5 w-3.5 text-orange-600" /> {lm.name}
                    </span>
                    <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[9px] font-bold text-orange-800">{lm.category}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    Nearest stop: <strong>{lm.nearest_stop}</strong> • Walk: {lm.walk_km} km (~{lm.walking_minutes} min)
                  </div>
                  <div className="mt-1 text-[11px] font-semibold text-blue-700">Buses: {lm.routes.join(", ")}</div>
                </div>
              ))}
            </div>
          )}

          {tab === "timetable" && tt && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900"><Clock className="h-4 w-4 text-blue-600" /> Bus {tt.bus_number}</span>
                <select value={selectedBus} onChange={(e) => setSelectedBus(e.target.value)} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-bold">
                  {routes.map((r) => <option key={r.bus_number} value={r.bus_number}>{r.bus_number}</option>)}
                </select>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <div className="font-bold">{tt.route_name}</div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                  <div>First: <strong>{tt.first_departure}</strong></div>
                  <div>Last: <strong>{tt.last_departure}</strong></div>
                  <div>Frequency: <strong>{tt.frequency}</strong></div>
                </div>
                <p className="mt-2 text-[11px]">{tt.source_note}</p>
              </div>
              {tt.gtfs_cross_reference.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-bold text-slate-700">Matched APSRTC GTFS Routes (Port 4000)</div>
                  {tt.gtfs_cross_reference.map((g) => (
                    <div key={g.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <div className="font-semibold text-slate-900">{g.longName}</div>
                      <div className="text-[10px] text-slate-500">{g.category} • ID {g.id}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "live" && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 font-bold">
                <Radio className={`h-4 w-4 ${live?.tracking_type === "LIVE_GPS" ? "text-emerald-600 animate-pulse" : "text-amber-600"}`} />
                <span>
                  {live?.tracking_type === "LIVE_GPS"
                    ? `${live.count} Live GPS buses within 15 km of Duvvada`
                    : live?.message ?? "No live GPS buses matched near Duvvada right now (Predicted Location mode)."}
                </span>
              </div>
              {live?.data.map((v) => (
                <div key={v.vehicleId} className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                  <div className="flex justify-between font-bold text-emerald-900">
                    <span>{v.vehicleLabel ?? v.vehicleId}</span>
                    <span>{v.distance_from_duvvada_km} km</span>
                  </div>
                  <div className="text-[11px] text-slate-600">{v.routeName ?? "APSRTC Live Bus"} • LIVE GPS</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Full-Height Color-Coded Map */}
      <div className="relative h-[55vh] min-h-[340px] flex-1 lg:h-auto lg:min-h-[420px]">
        <DuvvadaMap
          stops={activeRoute?.stops ?? []}
          villages={tab === "villages" || tab === "routes" ? villages : []}
          landmarks={tab === "landmarks" ? landmarks : []}
          liveVehicles={tab === "live" ? (live?.data ?? []) : []}
        />
        <div className="absolute bottom-3 left-3 right-3 z-[400] max-w-md rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-[10px] shadow-md backdrop-blur space-y-1 sm:right-auto">
          <div className="font-bold text-slate-800">Map Marker Legend</div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-600">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-green-600" /> Start</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Intermediate</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-purple-600" /> Interchange</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Destination</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-teal-600" /> Village</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> Landmark</span>
          </div>
        </div>
      </div>
    </div>
  );
}
