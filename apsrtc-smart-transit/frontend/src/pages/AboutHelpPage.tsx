import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Database, Radio, ShieldCheck, ExternalLink, Terminal } from "lucide-react";
import { api } from "../services/api";
import { StatusBadge } from "../components/common/StatusBadge";

export function AboutHelpPage() {
  const { data: health } = useQuery({ queryKey: ["health"], queryFn: api.health });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0a2240] sm:text-3xl">
          About &amp; Data Freshness Guide
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Understanding APSRTC Smart Transit data sources, reliability labels, and setup instructions.
        </p>
      </div>

      {/* Live System Status */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-[#0a2240]">Current System Status</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Database className="h-3.5 w-3.5" /> Static Dataset
            </div>
            <div className="mt-1 font-bold text-slate-900">
              {health?.dataset.loaded ? `${health.dataset.routesCount} routes / ${health.dataset.stopsCount} stops` : "Not Loaded"}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">{health?.dataset.mode ?? "—"}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Radio className="h-3.5 w-3.5" /> Live GPS Feed
            </div>
            <div className="mt-1.5">
              <StatusBadge freshness={health?.realtime.status ?? "UNAVAILABLE"} />
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {health?.realtime.activeVehicles ?? 0} tracked vehicles
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5" /> AI Voice Engine
            </div>
            <div className="mt-1 font-bold text-slate-900">
              {health?.assistant.openaiConfigured ? "OpenAI Active" : "Grounded Fallback"}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">English &amp; తెలుగు</div>
          </div>
        </div>
      </div>

      {/* Freshness Legend */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-[#0a2240]">Data Reliability Labels</h2>
        <div className="mt-4 space-y-3 text-sm text-slate-600">
          <div className="flex items-center gap-3">
            <StatusBadge freshness="LIVE" />
            <span>Verified live vehicle GPS coordinates from the GTFS-Realtime feed within the freshness window.</span>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge freshness="ESTIMATED" />
            <span>Calculated arrival or delay using available GTFS-Realtime TripUpdates or speed estimates.</span>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge freshness="SCHEDULED" />
            <span>Based strictly on the static GTFS timetable. Does not guarantee physical bus presence or seat availability.</span>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge freshness="STALE" />
            <span>Last known GPS position older than the configured freshness threshold.</span>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge freshness="UNAVAILABLE" />
            <span>No live GPS or verified feed currently available. We never simulate fake live positions.</span>
          </div>
        </div>
      </div>

      {/* Setup Commands */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 text-base font-bold text-[#0a2240]">
          <Terminal className="h-4 w-4 text-blue-600" />
          Loading Real APSRTC GTFS Data
        </div>
        <div className="mt-3 space-y-2 rounded-xl bg-[#061529] p-4 font-mono text-xs text-blue-100 overflow-x-auto">
          <div># 1. Fetch official open GTFS archive from reclaimchennai/apsrtc</div>
          <div className="text-emerald-300">npm run gtfs:fetch</div>
          <div className="pt-2"># 2. Optional: start PostgreSQL and import GTFS into Prisma DB</div>
          <div className="text-emerald-300">docker compose up -d postgres</div>
          <div className="text-emerald-300">npm --prefix backend run prisma:push</div>
          <div className="text-emerald-300">npm run gtfs:import</div>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-xs font-medium text-blue-700">
          <a href="https://github.com/reclaimchennai/apsrtc" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
            reclaimchennai/apsrtc Repository <ExternalLink className="h-3 w-3" />
          </a>
          <a href="https://www.apsrtc.ap.gov.in/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
            APSRTC Official Website <ExternalLink className="h-3 w-3" />
          </a>
          <a href="https://www.apsrtconline.in/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
            APSRTC Online Booking <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
