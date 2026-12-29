import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Play, Pause, RotateCcw, AlertTriangle, Gauge, Clock, MapPin } from "lucide-react";
import { api } from "../api";
import type { AlternativeBusDTO, BusSnapshotDTO } from "../types";
import { RoadMitraMap } from "../components/RoadMitraMap";
import { DataSourceBadge } from "../components/DataSourceBadge";

export function TrackingPage() {
  const [params, setParams] = useSearchParams();
  const [buses, setBuses] = useState<BusSnapshotDTO[]>([]);
  const [selectedId, setSelectedId] = useState(params.get("busId") ?? "RM-BUS-101");
  const [snap, setSnap] = useState<BusSnapshotDTO | null>(null);
  const [alts, setAlts] = useState<AlternativeBusDTO[]>([]);

  useEffect(() => {
    api.buses().then((res) => setBuses(res.data)).catch(() => {});
  }, []);

  const fetchSnap = (id: string) => {
    api.busDetail(id).then((res) => setSnap(res.data)).catch(() => {});
    api.alternatives(id).then((res) => setAlts(res.data)).catch(() => {});
  };

  useEffect(() => {
    fetchSnap(selectedId);
    const t = setInterval(() => fetchSnap(selectedId), 1200);
    return () => clearInterval(t);
  }, [selectedId]);

  const sendControl = async (body: Parameters<typeof api.controlSimulation>[1]) => {
    const res = await api.controlSimulation(selectedId, body);
    setSnap(res.data);
  };

  return (
    <div className="flex flex-col lg:h-[calc(100vh-6rem)] lg:flex-row">
      {/* Control & Dynamic ETA Sidebar */}
      <div className="flex w-full shrink-0 flex-col overflow-y-auto border-b border-slate-200 bg-white p-4 lg:w-[420px] lg:border-r lg:border-b-0">
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900">
          ⚠ SIMULATED BUS LOCATION – NOT ACTUAL GPS TRACKING
        </div>

        <label className="mt-3 text-[11px] font-bold uppercase text-slate-500">Select Bus</label>
        <select
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setParams({ busId: e.target.value });
          }}
          className="mt-1 h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold outline-none focus:border-blue-500"
        >
          {buses.map((b) => (
            <option key={b.bus_id} value={b.bus_id}>
              {b.bus_name} ({b.departure_time})
            </option>
          ))}
        </select>

        {snap && (
          <>
            {/* Controls */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                {snap.simulation_status === "RUNNING" ? (
                  <button
                    type="button"
                    onClick={() => void sendControl({ action: "PAUSE" })}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Pause className="h-3.5 w-3.5" /> Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void sendControl({ action: snap.simulation_status === "PAUSED" ? "RESUME" : "START" })}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800"
                  >
                    <Play className="h-3.5 w-3.5" /> {snap.simulation_status === "PAUSED" ? "Resume" : "Start Simulation"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void sendControl({ action: "RESET" })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500">Speed</span>
                  <select
                    value={snap.speed_multiplier}
                    onChange={(e) => void sendControl({ action: "UPDATE", speed_multiplier: Number(e.target.value) })}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-semibold"
                  >
                    <option value={5}>5x</option>
                    <option value={12}>12x</option>
                    <option value={30}>30x</option>
                    <option value={60}>60x (Fast Demo)</option>
                  </select>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500">Traffic Mode</span>
                  <select
                    value={snap.traffic_mode}
                    onChange={(e) =>
                      void sendControl({
                        action: "UPDATE",
                        traffic_mode: e.target.value as BusSnapshotDTO["traffic_mode"],
                      })
                    }
                    className="mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-semibold"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="SLOW">Slow</option>
                    <option value="HEAVY_TRAFFIC">Heavy Traffic</option>
                    <option value="RANDOM">Random Delays</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void sendControl({ action: "DELAY", inject_delay_minutes: 10 })}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-100 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200"
              >
                <AlertTriangle className="h-3.5 w-3.5" /> Simulate +10 min Traffic Delay
              </button>
            </div>

            {/* Key Readout */}
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <div className="flex items-center gap-1 text-[10px] text-slate-500"><Clock className="h-3 w-3" /> Sim Clock</div>
                <div className="text-sm font-extrabold text-slate-900">{snap.simulation_time}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <div className="flex items-center gap-1 text-[10px] text-slate-500"><Gauge className="h-3 w-3" /> Confidence</div>
                <div className="text-sm font-extrabold text-blue-700">{Math.round(snap.prediction_confidence * 100)}%</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <div className="text-[10px] text-slate-500">Remaining Dist</div>
                <div className="text-sm font-extrabold text-slate-900">{snap.remaining_distance_km} km</div>
              </div>
              <div className="rounded-xl bg-amber-50 p-2.5">
                <div className="text-[10px] text-amber-700">Accumulated Delay</div>
                <div className="text-sm font-extrabold text-amber-800">+{snap.delay_minutes} min</div>
              </div>
            </div>

            {/* Scheduled vs Predicted Stop Table */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Scheduled vs Predicted ETAs</span>
                <DataSourceBadge type="PREDICTED" />
              </div>
              <div className="space-y-1.5">
                {snap.predicted_etas.map((st) => (
                  <div
                    key={st.stop_id}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                      st.status === "CURRENT"
                        ? "border-blue-400 bg-blue-50"
                        : st.status === "PASSED"
                          ? "border-slate-200 bg-slate-50 opacity-70"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1 font-bold text-slate-900">
                        <MapPin className="h-3 w-3 text-blue-600" /> {st.stop_name}
                      </div>
                      <div className="text-[10px] text-slate-500">Sched: {st.scheduled_arrival}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-indigo-700">{st.predicted_arrival}</div>
                      {st.delay_minutes > 0 && (
                        <div className="text-[10px] font-bold text-amber-700">+{st.delay_minutes}m</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Alternative Buses if delayed */}
            {alts.length > 0 && (
              <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs">
                <div className="font-bold text-indigo-900">
                  {snap.delay_minutes > 0 ? "Bus Delayed — Alternative Buses on Route" : "Other Buses on This Route (Sample)"}
                </div>
                <div className="mt-2 space-y-1.5">
                  {alts.map((a) => (
                    <Link
                      key={a.bus_id}
                      to={`/tracking?busId=${encodeURIComponent(a.bus_id)}`}
                      onClick={() => setSelectedId(a.bus_id)}
                      className="flex items-center justify-between rounded-lg bg-white px-2.5 py-2 font-medium hover:bg-indigo-100/50"
                    >
                      <span>{a.bus_name} ({a.departure_time})</span>
                      <span className="text-indigo-700">ETA {a.estimated_arrival}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Interactive Map */}
      <div className="relative h-[55vh] min-h-[340px] flex-1 lg:h-auto lg:min-h-[420px]">
        <RoadMitraMap
          stops={snap?.predicted_etas ?? []}
          busPosition={snap?.simulated_position ?? null}
          busName={snap?.bus_name}
          bearing={snap?.bearing ?? 0}
          delayed={(snap?.delay_minutes ?? 0) > 0}
        />
      </div>
    </div>
  );
}
