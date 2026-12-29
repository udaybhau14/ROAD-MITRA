import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Clock, Navigation, Search, AlertTriangle } from "lucide-react";
import { api } from "../api";
import type { BusSnapshotDTO } from "../types";
import { DataSourceBadge } from "../components/DataSourceBadge";

const PRESETS = [
  { source: "Eluru", destination: "Nuzvid" },
  { source: "Eluru", destination: "Taripalli Gudimala" },
  { source: "Taripalli Gudimala", destination: "Nuzvid" },
  { source: "Vijayawada", destination: "Eluru" },
  { source: "Vijayawada", destination: "Guntur" },
];

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [source, setSource] = useState(params.get("source") ?? "Eluru");
  const [destination, setDestination] = useState(params.get("destination") ?? "Nuzvid");
  const [results, setResults] = useState<BusSnapshotDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const runSearch = async (src: string, dst: string) => {
    setLoading(true);
    setSearched(true);
    try {
      const res = await api.searchBuses(src, dst);
      setResults(res.data);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const s = params.get("source");
    const d = params.get("destination");
    if (s && d) {
      setSource(s);
      setDestination(d);
      void runSearch(s, d);
    }
  }, [params]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!source.trim() || !destination.trim()) return;
    setParams({ source: source.trim(), destination: destination.trim() });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Bus Search &amp; Route Planner</h1>
        <p className="text-sm text-slate-600">
          Supports intermediate stops (for example: <strong>Eluru → Taripalli Gudimala → Nuzvid</strong>). All demo timetables are sample data.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-12">
        <input
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Starting stop"
          className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-blue-500 sm:col-span-5"
        />
        <input
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          placeholder="Destination stop"
          className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-blue-500 sm:col-span-5"
        />
        <button
          type="submit"
          className="flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800 sm:col-span-2"
        >
          <Search className="h-4 w-4" /> Search
        </button>

        <div className="flex flex-wrap gap-2 sm:col-span-12">
          {PRESETS.map((p) => (
            <button
              key={`${p.source}-${p.destination}`}
              type="button"
              onClick={() => setParams(p)}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
            >
              {p.source} → {p.destination}
            </button>
          ))}
        </div>
      </form>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Searching sample buses...</div>
      ) : searched && results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
          No sample buses found serving <strong>{source}</strong> → <strong>{destination}</strong>. Try one of the quick presets above.
        </div>
      ) : (
        <div className="space-y-4">
          {results.map((b) => (
            <div key={b.bus_id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-blue-700 px-2 py-0.5 text-[11px] font-bold text-white">{b.bus_type}</span>
                    <DataSourceBadge type={b.simulation_status === "RUNNING" ? "SIMULATED" : "SCHEDULED"} />
                    <DataSourceBadge type="PREDICTED" />
                    {b.delay_minutes > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        <AlertTriangle className="h-3 w-3" /> +{b.delay_minutes}m delay
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">{b.bus_name}</h3>
                  <p className="text-xs text-slate-500">{b.route_name}</p>
                </div>

                <Link
                  to={`/tracking?busId=${encodeURIComponent(b.bus_id)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
                >
                  <Navigation className="h-3.5 w-3.5" /> Track Simulation
                </Link>
              </div>

              {b.boarding_stop && b.alighting_stop && (
                <div className="mt-4 flex flex-wrap items-center gap-6 text-sm">
                  <div>
                    <div className="text-xs text-slate-500">Scheduled: {b.boarding_stop.scheduled_departure}</div>
                    <div className="text-lg font-extrabold text-slate-900">Pred: {b.boarding_stop.predicted_arrival}</div>
                    <div className="text-xs font-semibold text-blue-700">{b.boarding_stop.stop_name}</div>
                  </div>
                  <div className="text-center text-xs text-slate-500">
                    <div className="font-semibold">{b.journey_duration_min} min • {b.journey_distance_km} km</div>
                    <ArrowRight className="mx-auto my-0.5 h-4 w-4 text-slate-400" />
                    <div>{(b.intermediate_stops?.length ?? 2) - 2} intermediate stops</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Scheduled: {b.alighting_stop.scheduled_arrival}</div>
                    <div className="text-lg font-extrabold text-indigo-700">Pred: {b.alighting_stop.predicted_arrival}</div>
                    <div className="text-xs font-semibold text-emerald-700">{b.alighting_stop.stop_name}</div>
                  </div>
                </div>
              )}

              {b.intermediate_stops && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-500"><Clock className="h-3 w-3" /> Stops:</span>
                  {b.intermediate_stops.map((st) => (
                    <span key={st.stop_id} className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                      {st.stop_name} ({st.predicted_arrival})
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
