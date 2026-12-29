import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  Bus,
  Clock,
  Compass,
  MapPin,
  Mic,
  Radio,
  Search,
  Sparkles,
  ArrowRight,
  Database,
  AlertTriangle,
} from "lucide-react";
import { motion } from "framer-motion";
import { api } from "../services/api";
import { StationAutocomplete } from "../components/common/StationAutocomplete";
import { getTodayIsoDate } from "../utils/format";

const QUICK_CARDS = [
  {
    title: "Find Buses",
    desc: "Search verified APSRTC routes, timings & stops",
    to: "/plan",
    icon: Search,
    accent: "bg-blue-600",
  },
  {
    title: "Track Your Bus",
    desc: "Interactive OpenStreetMap live GPS tracking",
    to: "/tracking",
    icon: Radio,
    accent: "bg-emerald-600",
  },
  {
    title: "Next Available Bus",
    desc: "Real countdowns from timetable & live updates",
    to: "/plan?upcomingOnly=true",
    icon: Clock,
    accent: "bg-indigo-600",
  },
  {
    title: "Nearby Bus Stops",
    desc: "Find closest APSRTC stops using location",
    to: "/nearby",
    icon: MapPin,
    accent: "bg-sky-600",
  },
  {
    title: "Ask AI Assistant",
    desc: "Speak in English or తెలుగు for instant help",
    to: "/assistant",
    icon: Mic,
    accent: "bg-[#0a2240]",
  },
];

const POPULAR_ROUTES = [
  { from: "Vijayawada", to: "Guntur" },
  { from: "Vijayawada", to: "Mangalagiri" },
  { from: "Vijayawada", to: "Visakhapatnam" },
  { from: "Guntur", to: "Vijayawada" },
  { from: "Tirupati", to: "Nellore" },
];

export function HomePage() {
  const navigate = useNavigate();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [date, setDate] = useState(getTodayIsoDate());

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
    refetchInterval: 30000,
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!from.trim() || !to.trim()) return;
    navigate(
      `/plan?from=${encodeURIComponent(from.trim())}&to=${encodeURIComponent(to.trim())}&date=${encodeURIComponent(date)}`,
    );
  };

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
  };

  const datasetLoaded = health?.dataset.loaded ?? false;

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#061529] via-[#0a2240] to-[#13427c] text-white">
        <div className="pointer-events-none absolute inset-0 opacity-20 bg-[radial-gradient(#60a5fa_1px,transparent_1px)] [background-size:24px_24px]" />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="max-w-3xl"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-blue-100 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-blue-300" />
              English &amp; తెలుగు AI Voice Assistant Powered
            </div>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              Your Journey. <span className="text-blue-300">Our Intelligence.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base text-blue-100/90 sm:text-lg">
              Find buses, track live locations, and travel smarter with your AI-powered APSRTC assistant.
            </p>
          </motion.div>

          {/* Search Card */}
          <motion.form
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            onSubmit={handleSearch}
            className="mt-9 rounded-2xl bg-white p-4 text-slate-900 shadow-2xl sm:p-5"
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <div className="md:col-span-4">
                <StationAutocomplete
                  id="home-from"
                  label="From Station"
                  placeholder="e.g. Vijayawada"
                  value={from}
                  onChange={setFrom}
                />
              </div>

              <div className="flex justify-center md:col-span-1">
                <button
                  type="button"
                  onClick={handleSwap}
                  title="Swap stations"
                  className="mb-1 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                </button>
              </div>

              <div className="md:col-span-3">
                <StationAutocomplete
                  id="home-to"
                  label="To Station"
                  placeholder="e.g. Guntur"
                  value={to}
                  onChange={setTo}
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="home-date"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Journey Date
                </label>
                <input
                  id="home-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="flex h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0a2240] to-[#1d5bd6] px-4 text-sm font-semibold text-white shadow-md transition hover:brightness-110"
                >
                  <Search className="h-4 w-4" />
                  Search Buses
                </button>
              </div>
            </div>
          </motion.form>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Transparent data source notice if empty */}
        {health && !datasetLoaded && (
          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <div className="font-semibold">GTFS timetable dataset not yet loaded</div>
                <p className="text-xs text-amber-800">
                  We never fabricate bus schedules. Run <code className="rounded bg-amber-100 px-1.5 py-0.5">npm run gtfs:fetch</code> in the project root (or import into PostgreSQL with <code className="rounded bg-amber-100 px-1.5 py-0.5">npm run gtfs:import</code>) to load verified APSRTC routes and stops.
                </p>
              </div>
            </div>
            <Link
              to="/about"
              className="shrink-0 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Setup Guide
            </Link>
          </div>
        )}

        {/* Quick Access Cards */}
        <section className="mt-10">
          <h2 className="text-lg font-bold text-slate-900">Quick Access</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {QUICK_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.title}
                  to={card.to}
                  className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm ${card.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-sm font-bold text-slate-900 group-hover:text-blue-700">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{card.desc}</p>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Live Transport Overview (real backend counts only) */}
        <section className="mt-12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">Live Transport Overview</h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Database className="h-3.5 w-3.5" />
              Source:{" "}
              {health
                ? health.dataset.mode === "postgres"
                  ? "PostgreSQL (GTFS)"
                  : health.dataset.mode === "gtfs-memory"
                    ? "Local GTFS Archive"
                    : "Awaiting GTFS Import"
                : "Connecting..."}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <OverviewStat
              label="Available Routes"
              value={health && datasetLoaded ? health.dataset.routesCount.toLocaleString() : "—"}
              sub={datasetLoaded ? "From GTFS routes.txt" : "No dataset loaded"}
              icon={Compass}
            />
            <OverviewStat
              label="Available Stations"
              value={health && datasetLoaded ? health.dataset.stopsCount.toLocaleString() : "—"}
              sub={datasetLoaded ? "From GTFS stops.txt" : "No dataset loaded"}
              icon={MapPin}
            />
            <OverviewStat
              label="Tracked Vehicles"
              value={
                health?.realtime.status === "LIVE"
                  ? health.realtime.activeVehicles.toLocaleString()
                  : health?.realtime.status === "STALE"
                    ? `${health.realtime.activeVehicles} (stale)`
                    : "Unavailable"
              }
              sub={
                health?.realtime.status === "LIVE"
                  ? "Live GTFS-RT GPS"
                  : "Live feed temporarily unavailable"
              }
              icon={Radio}
              live={health?.realtime.status === "LIVE"}
            />
            <OverviewStat
              label="Scheduled Trips"
              value={health && datasetLoaded ? health.dataset.tripsCount.toLocaleString() : "—"}
              sub={datasetLoaded ? "Across all service days" : "No dataset loaded"}
              icon={Bus}
            />
          </div>
        </section>

        {/* Popular Route Suggestions */}
        <section className="mt-12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Popular Search Suggestions</h2>
              <p className="text-xs text-slate-500">
                Suggested searches loaded against your live GTFS database — not guaranteed operating services.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {POPULAR_ROUTES.map((r) => (
              <Link
                key={`${r.from}-${r.to}`}
                to={`/plan?from=${encodeURIComponent(r.from)}&to=${encodeURIComponent(r.to)}&date=${encodeURIComponent(getTodayIsoDate())}`}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm transition hover:border-blue-300 hover:bg-blue-50/40"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <span>{r.from}</span>
                  <ArrowRight className="h-4 w-4 text-blue-600" />
                  <span>{r.to}</span>
                </div>
                <span className="text-xs font-medium text-blue-600">Check buses</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Multilingual Voice CTA */}
        <section className="mt-12 overflow-hidden rounded-3xl bg-gradient-to-r from-[#061529] via-[#0f315c] to-[#1d5bd6] p-7 text-white shadow-xl sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-blue-100">
                <Mic className="h-3.5 w-3.5" /> Voice-First Accessibility
              </div>
              <h2 className="mt-3 text-2xl font-extrabold sm:text-3xl">
                Just ask in English or తెలుగు
              </h2>
              <p className="mt-2 text-sm text-blue-100/90">
                “విజయవాడ నుండి గుంటూరుకు తదుపరి బస్సు ఎప్పుడు ఉంది?” — Our AI voice assistant retrieves verified backend data before answering aloud.
              </p>
            </div>
            <Link
              to="/assistant"
              className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-[#0a2240] shadow-lg transition hover:bg-blue-50"
            >
              <Mic className="h-4 w-4" />
              Open Voice Assistant
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

function OverviewStat({
  label,
  value,
  sub,
  icon: Icon,
  live,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  live?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <Icon className={`h-4 w-4 ${live ? "text-emerald-600" : "text-blue-600"}`} />
      </div>
      <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{value}</div>
      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
        {live && <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />}
        <span>{sub}</span>
      </div>
    </div>
  );
}
