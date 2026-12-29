import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Clock, Loader2, MapPin, ChevronRight } from "lucide-react";
import { api } from "../services/api";
import { EmptyState, ErrorState } from "../components/common/EmptyState";

export function TimetablePage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["routes", query, category],
    queryFn: () => api.routes({ q: query || undefined, category: category || undefined, limit: 80 }),
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["route-detail", selectedRouteId],
    queryFn: () => api.routeDetail(selectedRouteId!),
    enabled: Boolean(selectedRouteId),
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-extrabold tracking-tight text-[#0a2240] sm:text-3xl">
        Bus Timetable &amp; Routes
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Browse verified static GTFS routes, bus categories, and stop-by-stop schedules.
      </p>

      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by route name, city, or ID..."
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:bg-white"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-500"
        >
          <option value="">All Categories</option>
          {(data?.categories ?? []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-2.5">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading timetable routes...
            </div>
          ) : isError ? (
            <ErrorState description={error instanceof Error ? error.message : "Failed to load routes."} onRetry={() => void refetch()} />
          ) : !data || data.data.length === 0 ? (
            <EmptyState
              title="No routes available"
              description="No GTFS routes match your search yet. Ensure the APSRTC GTFS dataset is fetched/imported."
            />
          ) : (
            data.data.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRouteId(r.id)}
                className={`flex w-full items-center justify-between rounded-xl border p-4 text-left transition ${
                  selectedRouteId === r.id
                    ? "border-blue-500 bg-blue-50 shadow-sm"
                    : "border-slate-200 bg-white hover:border-blue-300"
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#0a2240] px-2 py-0.5 text-[10px] font-bold text-white">
                      {r.category}
                    </span>
                    {r.shortName && (
                      <span className="text-xs font-semibold text-blue-700">{r.shortName}</span>
                    )}
                  </div>
                  <div className="mt-1 truncate text-sm font-semibold text-slate-900">{r.longName}</div>
                  <div className="text-[11px] text-slate-400">Route ID: {r.id}</div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {!selectedRouteId ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" />}
              title="Select a route"
              description="Click any route on the left to inspect its scheduled stops and departure times."
            />
          ) : detailLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading route stops...
            </div>
          ) : detail ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <span className="rounded bg-[#0a2240] px-2 py-0.5 text-xs font-bold text-white">
                    {detail.data.route.category}
                  </span>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">
                    {detail.data.route.longName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {detail.data.tripCount} sample trips loaded • Static GTFS Schedule (SCHEDULED)
                  </p>
                </div>
              </div>

              <div className="mt-5 relative ml-3 border-l-2 border-blue-200 pl-6">
                {detail.data.stops.length === 0 ? (
                  <p className="text-sm text-slate-500">No stop times recorded for this route.</p>
                ) : (
                  detail.data.stops.map((s) => (
                    <div key={`${s.stopId}-${s.stopSequence}`} className="relative pb-4 last:pb-0">
                      <span className="absolute -left-[30px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-blue-600 shadow" />
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {s.stopName}
                        </div>
                        <span className="text-xs font-semibold text-blue-700">
                          {s.departure ?? s.arrival ?? "—"}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
