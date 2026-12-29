import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPin, Navigation, Route as RouteIcon } from "lucide-react";
import { api } from "../api";
import type { RouteDTO } from "../types";
import { DataSourceBadge } from "../components/DataSourceBadge";

export function RouteDetailsPage() {
  const [params] = useSearchParams();
  const [routes, setRoutes] = useState<RouteDTO[]>([]);
  const [selected, setSelected] = useState<RouteDTO | null>(null);

  useEffect(() => {
    api.routes().then((res) => {
      setRoutes(res.data);
      const qId = params.get("routeId");
      const pick = res.data.find((r) => r.route_id === qId) ?? res.data[0] ?? null;
      if (pick) {
        api.routeDetail(pick.route_id).then((d) => setSelected(d.data)).catch(() => setSelected(pick));
      }
    }).catch(() => {});
  }, [params]);

  const selectRoute = (id: string) => {
    api.routeDetail(id).then((d) => setSelected(d.data)).catch(() => {});
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Route Details &amp; Stop Sequences</h1>
        <p className="text-sm text-slate-600">Illustrative demonstration routes with realistic AP coordinates.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          {routes.map((r) => (
            <button
              key={r.route_id}
              type="button"
              onClick={() => selectRoute(r.route_id)}
              className={`w-full rounded-2xl border p-4 text-left transition ${
                selected?.route_id === r.route_id ? "border-blue-500 bg-blue-50 shadow-sm" : "border-slate-200 bg-white hover:border-blue-300"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <RouteIcon className="h-4 w-4 text-blue-600" /> {r.route_id}
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-800">{r.route_name}</div>
              <div className="mt-1 text-xs text-slate-500">
                {r.stops.length} stops • {r.total_distance_km} km • ~{r.total_duration_min} min
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8">
          {selected && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{selected.route_name}</h2>
                  <p className="text-xs text-slate-500">
                    Total distance: {selected.total_distance_km} km • Scheduled runtime: ~{selected.total_duration_min} min
                  </p>
                </div>
                <DataSourceBadge type="SCHEDULED" />
              </div>

              <div className="relative ml-3 border-l-2 border-blue-200 pl-6">
                {selected.stops.map((st, idx) => (
                  <div key={st.stop_id} className="relative pb-5 last:pb-0">
                    <span className="absolute -left-[30px] top-1 h-3.5 w-3.5 rounded-full border-2 border-white bg-blue-600 shadow" />
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                          <MapPin className="h-3.5 w-3.5 text-blue-600" /> {st.stop_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {st.latitude.toFixed(4)}, {st.longitude.toFixed(4)}
                        </div>
                      </div>
                      {idx < selected.distance_between_stops.length && (
                        <div className="text-right text-[11px] text-slate-500">
                          Next leg: {selected.distance_between_stops[idx]} km (~{selected.estimated_travel_time[idx]} min)
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {selected.buses && selected.buses.length > 0 && (
                <div className="border-t border-slate-100 pt-4">
                  <div className="mb-2 text-xs font-bold uppercase text-slate-500">Buses on this route</div>
                  <div className="flex flex-wrap gap-2">
                    {selected.buses.map((b) => (
                      <Link
                        key={b.bus_id}
                        to={`/tracking?busId=${encodeURIComponent(b.bus_id)}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800"
                      >
                        <Navigation className="h-3.5 w-3.5" /> {b.bus_name} ({b.departure_time})
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
