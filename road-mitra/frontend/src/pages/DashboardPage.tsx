import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bus, MapPin, Navigation, Search, Clock, AlertTriangle } from "lucide-react";
import { api } from "../api";
import type { BusSnapshotDTO, SearchLogDTO } from "../types";
import { DataSourceBadge } from "../components/DataSourceBadge";

export function DashboardPage() {
  const [buses, setBuses] = useState<BusSnapshotDTO[]>([]);
  const [searches, setSearches] = useState<SearchLogDTO[]>([]);
  const [counts, setCounts] = useState({ stops: 0, routes: 0, buses: 0, running_simulations: 0 });
  const [locText, setLocText] = useState("Not detected yet");

  const load = () => {
    api.health().then((h) => setCounts(h.counts)).catch(() => {});
    api.buses().then((b) => setBuses(b.data)).catch(() => {});
    api.adminSearches().then((s) => setSearches(s.data.slice(0, 5))).catch(() => {});
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setLocText("Geolocation unsupported");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setLocText(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`),
      () => setLocText("Permission denied — use manual selection"),
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Passenger Dashboard</h1>
          <p className="text-sm text-slate-600">
            Overview of simulated bus movements, dynamic ETAs, and recent searches.
          </p>
        </div>
        <button
          type="button"
          onClick={detectLocation}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-blue-50 hover:text-blue-700"
        >
          <MapPin className="h-4 w-4 text-emerald-600" />
          My Location: {locText}
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Demo Stops" value={String(counts.stops)} sub="Verified AP coordinates" />
        <StatCard label="Demo Routes" value={String(counts.routes)} sub="Sample corridors" />
        <StatCard label="Demo Buses" value={String(counts.buses)} sub="Simulated schedules" />
        <StatCard label="Active Simulations" value={String(counts.running_simulations)} sub="Running now" accent />
      </div>

      {/* Upcoming / Active Buses */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Bus className="h-4 w-4 text-blue-600" /> Buses &amp; Live Simulation ETAs
          </h2>
          <Link to="/search" className="text-xs font-semibold text-blue-600 hover:underline">
            Search all →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {buses.map((b) => (
            <div key={b.bus_id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">{b.bus_name}</div>
                  <div className="text-xs text-slate-500">{b.route_name}</div>
                </div>
                <DataSourceBadge type={b.simulation_status === "RUNNING" ? "SIMULATED" : "SCHEDULED"} />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-700">
                <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-blue-600" /> Sim Time: <strong>{b.simulation_time}</strong></span>
                <span>Next: <strong>{b.next_stop?.stop_name ?? "Completed"}</strong></span>
                {b.delay_minutes > 0 && (
                  <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5" /> +{b.delay_minutes}m delay
                  </span>
                )}
              </div>

              <div className="mt-3 flex gap-2">
                <Link
                  to={`/tracking?busId=${encodeURIComponent(b.bus_id)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Navigation className="h-3.5 w-3.5" /> Track Simulation
                </Link>
                <Link
                  to={`/routes?routeId=${encodeURIComponent(b.route_id)}`}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Route Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Searches */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Search className="h-4 w-4 text-sky-600" /> Recent Searches
        </h2>
        {searches.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">No searches recorded yet. Try searching Eluru → Taripalli Gudimala or Eluru → Nuzvid.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {searches.map((s) => (
              <Link
                key={s.id}
                to={`/search?source=${encodeURIComponent(s.source)}&destination=${encodeURIComponent(s.destination)}`}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
              >
                {s.source} → {s.destination} ({s.results_count})
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-5 shadow-sm ${accent ? "border-blue-200 bg-blue-50" : "border-slate-200 bg-white"}`}>
      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-3xl font-extrabold ${accent ? "text-blue-700" : "text-slate-900"}`}>{value}</div>
      <div className="mt-1 text-xs text-slate-500">{sub}</div>
    </div>
  );
}
