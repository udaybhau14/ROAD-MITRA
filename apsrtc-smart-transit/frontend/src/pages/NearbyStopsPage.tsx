import React, { useState } from "react";
import { MapPin, LocateFixed, Loader2, ExternalLink, Clock, Search } from "lucide-react";
import { api } from "../services/api";
import type { StopDTO } from "../types/transit";
import { EmptyState, ErrorState } from "../components/common/EmptyState";

export function NearbyStopsPage() {
  const [stops, setStops] = useState<StopDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [manualQuery, setManualQuery] = useState("");
  const [searchedManual, setSearchedManual] = useState(false);

  const findNearby = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser. Please search manually below.");
      return;
    }
    setLoading(true);
    setError(null);
    setSearchedManual(false);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setCoords({ lat, lon });
        try {
          const res = await api.nearbyStops(lat, lon, 10);
          setStops(res.data);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to load nearby stops.");
        } finally {
          setLoading(false);
        }
      },
      () => {
        setLoading(false);
        setError("Location permission denied. You can still search for APSRTC stations manually below.");
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    setLoading(true);
    setError(null);
    setSearchedManual(true);
    setCoords(null);
    try {
      const res = await api.searchStops(manualQuery.trim(), 20);
      setStops(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Manual station search failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-extrabold tracking-tight text-[#0a2240] sm:text-3xl">
        Nearby Bus Stops
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Allow location access to discover nearby APSRTC stops with upcoming scheduled departures, or search manually.
      </p>

      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row">
        <button
          type="button"
          onClick={findNearby}
          disabled={loading}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0a2240] to-[#1d5bd6] px-5 text-sm font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
          Use My Location
        </button>

        <form onSubmit={handleManualSearch} className="flex flex-1 gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              placeholder="Or search a station name manually..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>
          <button
            type="submit"
            className="h-11 rounded-xl border border-slate-200 bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Search
          </button>
        </form>
      </div>

      {coords && (
        <p className="mt-3 text-xs text-slate-500">
          Showing APSRTC stops within 10 km of ({coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}).
        </p>
      )}

      <div className="mt-6 space-y-3">
        {error && <ErrorState title="Could not get location" description={error} />}

        {!loading && !error && stops.length === 0 ? (
          <EmptyState
            icon={<MapPin className="h-6 w-6" />}
            title={searchedManual || coords ? "No verified stops found" : "Find stops near you"}
            description={
              searchedManual || coords
                ? "No GTFS stops matched your location or query. Ensure the APSRTC GTFS dataset is loaded."
                : "Click 'Use My Location' above or search for a city/depot name manually."
            }
          />
        ) : (
          stops.map((stop) => (
            <div
              key={stop.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-blue-600" />
                    <h3 className="text-base font-bold text-slate-900">{stop.name}</h3>
                    {typeof stop.distanceKm === "number" && (
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                        {stop.distanceKm} km away
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Stop ID: {stop.id} • {stop.lat.toFixed(4)}, {stop.lon.toFixed(4)}
                  </p>
                </div>

                <a
                  href={`https://www.openstreetmap.org/directions?to=${stop.lat}%2C${stop.lon}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  Directions <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              {stop.upcomingDepartures && stop.upcomingDepartures.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Upcoming Scheduled Departures
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {stop.upcomingDepartures.map((d) => (
                      <div
                        key={`${d.tripId}-${d.departure}`}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-semibold text-slate-800">{d.serviceName}</div>
                          <div className="text-[11px] text-slate-500">{d.category}</div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="inline-flex items-center gap-1 font-bold text-[#0a2240]">
                            <Clock className="h-3 w-3 text-blue-600" />
                            {d.departure}
                          </div>
                          <div className="text-[10px] text-slate-500">in {d.minutesUntil}m</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
