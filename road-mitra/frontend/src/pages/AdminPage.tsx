import React, { useEffect, useState } from "react";
import { Plus, Play, Pause, RotateCcw, Sliders, Search } from "lucide-react";
import { api } from "../api";
import type { BusSnapshotDTO, RouteDTO, SearchLogDTO } from "../types";

export function AdminPage() {
  const [buses, setBuses] = useState<BusSnapshotDTO[]>([]);
  const [routes, setRoutes] = useState<RouteDTO[]>([]);
  const [searches, setSearches] = useState<SearchLogDTO[]>([]);
  const [maxDelay, setMaxDelay] = useState(4);
  const [msg, setMsg] = useState<string | null>(null);

  const [newStop, setNewStop] = useState({ stop_id: "", stop_name: "", latitude: "16.75", longitude: "80.95", town: "" });
  const [newBus, setNewBus] = useState({
    bus_id: "",
    bus_name: "",
    bus_type: "Express",
    route_id: "RM-R1",
    departure_time: "10:00 AM",
    avg_speed_kmh: "38",
    stop_wait_minutes: "2",
  });

  const refresh = () => {
    api.buses().then((r) => setBuses(r.data)).catch(() => {});
    api.routes().then((r) => setRoutes(r.data)).catch(() => {});
    api.adminSearches().then((r) => setSearches(r.data)).catch(() => {});
    api.health().then((h) => setMaxDelay(h.max_random_delay_min)).catch(() => {});
  };

  useEffect(refresh, []);

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 4000);
  };

  const addStop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminAddStop({
        stop_id: newStop.stop_id.trim().toUpperCase(),
        stop_name: newStop.stop_name.trim(),
        latitude: Number(newStop.latitude),
        longitude: Number(newStop.longitude),
        town: newStop.town.trim() || undefined,
      });
      setNewStop({ stop_id: "", stop_name: "", latitude: "16.75", longitude: "80.95", town: "" });
      flash("Added new bus stop.");
      refresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : "Error adding stop");
    }
  };

  const addBus = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminAddBus({
        bus_id: newBus.bus_id.trim().toUpperCase(),
        bus_name: newBus.bus_name.trim(),
        bus_type: newBus.bus_type,
        route_id: newBus.route_id,
        departure_time: newBus.departure_time,
        avg_speed_kmh: Number(newBus.avg_speed_kmh),
        stop_wait_minutes: Number(newBus.stop_wait_minutes),
      });
      setNewBus({ ...newBus, bus_id: "", bus_name: "" });
      flash("Added new simulated bus and built timetable.");
      refresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : "Error adding bus");
    }
  };

  const saveDelay = async () => {
    await api.adminDelayConfig(maxDelay);
    flash(`Max random delay updated to ${maxDelay} min.`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Admin Dashboard</h1>
          <p className="text-sm text-slate-600">Manage demo stops, buses, delay parameters, and monitor simulations.</p>
        </div>
        {msg && <div className="rounded-xl bg-emerald-100 px-4 py-2 text-xs font-bold text-emerald-800">{msg}</div>}
      </div>

      {/* Simulation Monitor */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Sliders className="h-4 w-4 text-blue-600" /> Simulation Fleet Monitor
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <span>Max Random Delay (min):</span>
            <input
              type="number"
              min={0}
              max={30}
              value={maxDelay}
              onChange={(e) => setMaxDelay(Number(e.target.value))}
              className="w-16 rounded-lg border border-slate-200 px-2 py-1"
            />
            <button type="button" onClick={saveDelay} className="rounded-lg bg-slate-900 px-3 py-1 font-bold text-white">
              Save
            </button>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Bus</th>
                <th className="py-2 pr-3">Route</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Sim Time</th>
                <th className="py-2 pr-3">Delay</th>
                <th className="py-2">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {buses.map((b) => (
                <tr key={b.bus_id}>
                  <td className="py-2.5 pr-3 font-bold text-slate-900">{b.bus_name}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{b.route_id}</td>
                  <td className="py-2.5 pr-3"><span className="rounded bg-slate-100 px-2 py-0.5 font-semibold">{b.simulation_status}</span></td>
                  <td className="py-2.5 pr-3">{b.simulation_time}</td>
                  <td className="py-2.5 pr-3 font-bold text-amber-700">+{b.delay_minutes}m</td>
                  <td className="py-2.5 flex gap-1.5">
                    <button onClick={() => void api.controlSimulation(b.bus_id, { action: "START" }).then(refresh)} className="rounded bg-blue-600 p-1.5 text-white"><Play className="h-3 w-3" /></button>
                    <button onClick={() => void api.controlSimulation(b.bus_id, { action: "PAUSE" }).then(refresh)} className="rounded bg-amber-500 p-1.5 text-slate-950"><Pause className="h-3 w-3" /></button>
                    <button onClick={() => void api.controlSimulation(b.bus_id, { action: "RESET" }).then(refresh)} className="rounded bg-slate-200 p-1.5 text-slate-800"><RotateCcw className="h-3 w-3" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Bus & Stop Forms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={addStop} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Plus className="h-4 w-4 text-blue-600" /> Add Bus Stop</h3>
          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <input required placeholder="Stop ID (e.g. KMP)" value={newStop.stop_id} onChange={(e) => setNewStop({ ...newStop, stop_id: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5" />
            <input required placeholder="Stop Name" value={newStop.stop_name} onChange={(e) => setNewStop({ ...newStop, stop_name: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5" />
            <input required placeholder="Latitude" value={newStop.latitude} onChange={(e) => setNewStop({ ...newStop, latitude: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5" />
            <input required placeholder="Longitude" value={newStop.longitude} onChange={(e) => setNewStop({ ...newStop, longitude: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5" />
          </div>
          <button type="submit" className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800">Add Stop</button>
        </form>

        <form onSubmit={addBus} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Plus className="h-4 w-4 text-emerald-600" /> Add Simulated Bus</h3>
          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <input required placeholder="Bus ID (e.g. RM-BUS-401)" value={newBus.bus_id} onChange={(e) => setNewBus({ ...newBus, bus_id: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5" />
            <input required placeholder="Bus Name" value={newBus.bus_name} onChange={(e) => setNewBus({ ...newBus, bus_name: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5" />
            <select value={newBus.route_id} onChange={(e) => setNewBus({ ...newBus, route_id: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5">
              {routes.map((r) => <option key={r.route_id} value={r.route_id}>{r.route_name}</option>)}
            </select>
            <input required placeholder="Departure (e.g. 10:00 AM)" value={newBus.departure_time} onChange={(e) => setNewBus({ ...newBus, departure_time: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5" />
          </div>
          <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700">Create Bus &amp; Timetable</button>
        </form>
      </div>

      {/* Passenger Search Logs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Search className="h-4 w-4 text-sky-600" /> Passenger Search Logs</h3>
        <div className="mt-3 space-y-1.5 text-xs text-slate-600">
          {searches.length === 0 ? <p>No passenger searches yet.</p> : searches.map((s) => (
            <div key={s.id} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="font-semibold text-slate-800">{s.source} → {s.destination}</span>
              <span>{s.results_count} results</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
