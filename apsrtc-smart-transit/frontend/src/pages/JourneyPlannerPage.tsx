import React, { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRightLeft, Search, SlidersHorizontal, Loader2, Clock, Bus } from "lucide-react";
import { api } from "../services/api";
import type { JourneyServiceDTO } from "../types/transit";
import { getTodayIsoDate } from "../utils/format";
import { StationAutocomplete } from "../components/common/StationAutocomplete";
import { EmptyState, ErrorState } from "../components/common/EmptyState";
import { BusResultCard } from "../components/journey/BusResultCard";
import { RouteTimelineModal } from "../components/journey/RouteTimelineModal";

export function JourneyPlannerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFrom = searchParams.get("from") ?? "";
  const initialTo = searchParams.get("to") ?? "";
  const initialDate = searchParams.get("date") ?? getTodayIsoDate();
  const initialUpcoming = searchParams.get("upcomingOnly") === "true";

  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [date, setDate] = useState(initialDate);
  const [timePreference, setTimePreference] = useState("");
  const [busType, setBusType] = useState("");
  const [onlyLive, setOnlyLive] = useState(false);
  const [onlyWithUpdates, setOnlyWithUpdates] = useState(false);
  const [upcomingOnly, setUpcomingOnly] = useState(initialUpcoming);
  const [selectedRoute, setSelectedRoute] = useState<JourneyServiceDTO | null>(null);

  const submittedFrom = searchParams.get("from") ?? "";
  const submittedTo = searchParams.get("to") ?? "";
  const submittedDate = searchParams.get("date") ?? getTodayIsoDate();

  const canQuery = submittedFrom.trim().length > 0 && submittedTo.trim().length > 0;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      "journeys",
      submittedFrom,
      submittedTo,
      submittedDate,
      timePreference,
      busType,
      onlyLive,
      onlyWithUpdates,
      upcomingOnly,
    ],
    queryFn: () =>
      api.searchJourneys({
        from: submittedFrom,
        to: submittedTo,
        date: submittedDate,
        timePreference: timePreference || undefined,
        busType: busType || undefined,
        onlyLive,
        onlyWithUpdates,
        upcomingOnly,
      }),
    enabled: canQuery,
  });

  const busCategories = useMemo(() => {
    const set = new Set<string>();
    data?.services.forEach((s) => set.add(s.category));
    return Array.from(set).sort();
  }, [data]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!from.trim() || !to.trim()) return;
    setSearchParams({
      from: from.trim(),
      to: to.trim(),
      date,
      ...(upcomingOnly ? { upcomingOnly: "true" } : {}),
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0a2240] sm:text-3xl">
          Journey Planner
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Search verified APSRTC services between two stations with operating-date and intermediate-stop validation.
        </p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleSearch}
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
            <StationAutocomplete
              id="plan-from"
              label="From Station"
              placeholder="e.g. Vijayawada"
              value={from}
              onChange={setFrom}
            />
          </div>
          <div className="flex justify-center md:col-span-1">
            <button
              type="button"
              onClick={() => {
                setFrom(to);
                setTo(from);
              }}
              className="mb-0.5 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              <ArrowRightLeft className="h-4 w-4" />
            </button>
          </div>
          <div className="md:col-span-3">
            <StationAutocomplete
              id="plan-to"
              label="To Station"
              placeholder="e.g. Guntur"
              value={to}
              onChange={setTo}
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="plan-date" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Journey Date
            </label>
            <input
              id="plan-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="flex h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0a2240] to-[#1d5bd6] px-4 text-sm font-semibold text-white shadow-sm hover:brightness-110"
            >
              <Search className="h-4 w-4" /> Search Buses
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Filters:
          </span>

          <select
            value={timePreference}
            onChange={(e) => setTimePreference(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="">Any time</option>
            <option value="morning">Morning (5 AM – 12 PM)</option>
            <option value="afternoon">Afternoon (12 PM – 5 PM)</option>
            <option value="evening">Evening (5 PM – 9 PM)</option>
            <option value="night">Night (9 PM+)</option>
          </select>

          <select
            value={busType}
            onChange={(e) => setBusType(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="">All bus types</option>
            {busCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700">
            <input
              type="checkbox"
              checked={upcomingOnly}
              onChange={(e) => setUpcomingOnly(e.target.checked)}
              className="rounded text-blue-600"
            />
            <Clock className="h-3 w-3" /> Upcoming only
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyLive}
              onChange={(e) => setOnlyLive(e.target.checked)}
              className="rounded text-blue-600"
            />
            Live GPS only
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyWithUpdates}
              onChange={(e) => setOnlyWithUpdates(e.target.checked)}
              className="rounded text-blue-600"
            />
            Real-time updates only
          </label>
        </div>
      </form>

      {/* Results Area */}
      <div className="mt-6">
        {!canQuery ? (
          <EmptyState
            icon={<Bus className="h-6 w-6" />}
            title="Enter your origin and destination"
            description="Choose starting and ending APSRTC stations above, select a travel date, and click Search Buses."
          />
        ) : isLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-sm font-medium text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            Checking verified APSRTC schedules and live trip updates...
          </div>
        ) : isError ? (
          <ErrorState
            description={error instanceof Error ? error.message : "Failed to search buses."}
            onRetry={() => void refetch()}
          />
        ) : data && data.services.length === 0 ? (
          <EmptyState
            title="No verified bus services found for this journey."
            description={`No matching timetable trips operate from "${submittedFrom}" to "${submittedTo}" on ${submittedDate} with your selected filters. Try another date, broaden your filters, or ensure the GTFS dataset is loaded.`}
          />
        ) : (
          data && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="font-semibold text-slate-800">
                  {data.totalMatched} verified {data.totalMatched === 1 ? "service" : "services"} found
                  <span className="ml-1.5 font-normal text-slate-500">
                    ({submittedFrom} → {submittedTo} on {data.query.date})
                  </span>
                </div>
                {data.services[0] && (
                  <div className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                    Next bus departs at {data.services[0].expectedDeparture}
                  </div>
                )}
              </div>

              {data.services.map((service) => (
                <BusResultCard
                  key={`${service.tripId}-${service.boardingStop.sequence}`}
                  service={service}
                  onViewRoute={setSelectedRoute}
                />
              ))}
            </div>
          )
        )}
      </div>

      <RouteTimelineModal service={selectedRoute} onClose={() => setSelectedRoute(null)} />
    </div>
  );
}
