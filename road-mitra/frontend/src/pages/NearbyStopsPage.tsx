import React, { useState } from "react";
import { ExternalLink, LocateFixed, MapPin, Bus } from "lucide-react";
import { api } from "../api";
import type { StopDTO } from "../types";
import { DataSourceBadge } from "../components/DataSourceBadge";

const MANUAL_PRESETS = [
  { label: "Eluru Town", lat: 16.7107, lon: 81.0952 },
  { label: "Taripalli Gudimala", lat: 16.7845, lon: 80.9612 },
  { label: "Nuzvid Town", lat: 16.7875, lon: 80.8465 },
  { label: "Vijayawada", lat: 16.5062, lon: 80.6480 },
];

export function NearbyStopsPage() {
  const [stops, setStops] = useState<StopDTO[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [destFilter, setDestFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadFor = async (lat: number, lon: number, label: string, destination?: string) => {
    setCoords({ lat, lon, label });
    setError(null);
    try {
      const res = await api.nearbyStops(lat, lon, 60, destination || undefined);
      setStops(res.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load nearby stops");
    }
  };

  const useGps = () => {
    if (!navigator.geolocation) {
      setError("Browser geolocation unavailable. Select a manual location below.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => void loadFor(pos.coords.latitude, pos.coords.longitude, "Your GPS Location", destFilter),
      () => setError("GPS permission denied. Choose a manual town below."),
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Nearby Bus Stop Finder</h1>
        <p className="text-sm text-slate-600">
          Passenger GPS is used <strong>only</strong> to locate you — never to track buses.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={useGps}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
          >
            <LocateFixed className="h-4 w-4" /> Detect My Location
          </button>
          <input
            value={destFilter}
            onChange={(e) => setDestFilter(e.target.value)}
            placeholder="Optional destination filter (e.g. Nuzvid)"
            className="h-10 flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500">Manual demo location:</span>
          {MANUAL_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => void loadFor(p.lat, p.lon, p.label, destFilter)}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{error}</div>}
      {coords && (
        <div className="text-xs text-slate-600">
          Showing stops near <strong>{coords.label}</strong> ({coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}).
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {stops.map((s) => (
          <div key={s.stop_id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <MapPin className="h-4 w-4 text-blue-600" /> {s.stop_name}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{s.distance_km} km from passenger • ID {s.stop_id}</div>
              </div>
              <a
                href={`https://www.openstreetmap.org/directions?to=${s.latitude}%2C${s.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700"
              >
                Walk <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {s.upcoming_buses && s.upcoming_buses.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                {s.upcoming_buses.map((b) => (
                  <div key={b.bus_id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <Bus className="h-3.5 w-3.5 text-blue-600" /> {b.bus_name}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-indigo-700">{b.predicted_arrival}</span>
                      <DataSourceBadge type={b.eta_type === "SIMULATED" ? "SIMULATED" : "PREDICTED"} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
