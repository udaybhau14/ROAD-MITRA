import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Bus, MapPin, Navigation, Search, ShieldCheck, Sliders, Sparkles } from "lucide-react";

const FEATURES = [
  {
    title: "GPS-Independent Simulation",
    desc: "Progressively moves buses along real route coordinates with stop waiting times and configurable traffic delays.",
    icon: Sliders,
    color: "bg-blue-600",
  },
  {
    title: "Dynamic ETA Prediction",
    desc: "Automatically recalculates arrival times for every remaining stop using our modular NumPy ETA engine.",
    icon: Sparkles,
    color: "bg-indigo-600",
  },
  {
    title: "Intermediate Stop Search",
    desc: "Search between any two stops including intermediate towns like Eluru → Taripalli Gudimala → Nuzvid.",
    icon: Search,
    color: "bg-sky-600",
  },
  {
    title: "Full Transparency",
    desc: "Every screen clearly distinguishes Scheduled, Simulated, and Predicted ETAs — never pretending to be live GPS.",
    icon: ShieldCheck,
    color: "bg-amber-500",
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const [source, setSource] = useState("Eluru");
  const [destination, setDestination] = useState("Nuzvid");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!source.trim() || !destination.trim()) return;
    navigate(`/search?source=${encodeURIComponent(source)}&destination=${encodeURIComponent(destination)}`);
  };

  return (
    <div>
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 py-16 text-white sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold text-blue-200">
              <Bus className="h-3.5 w-3.5" /> BTech Final-Year Innovation Project
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              Road Mitra: <span className="text-sky-300">Smart Bus Simulation &amp; Dynamic ETA</span>
            </h1>
            <p className="mt-4 text-base text-blue-100/90 sm:text-lg">
              An affordable, GPS-hardware-independent bus movement simulation and dynamic arrival-time prediction platform built for passengers and campus demonstrations.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-9 grid max-w-4xl grid-cols-1 gap-3 rounded-2xl bg-white p-4 text-slate-900 shadow-2xl sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">From Stop</label>
              <input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g. Eluru"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">To Stop</label>
              <input
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. Nuzvid or Taripalli Gudimala"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
            <div className="flex items-end sm:col-span-4">
              <button
                type="submit"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white shadow hover:bg-blue-800"
              >
                <Search className="h-4 w-4" /> Find Buses
              </button>
            </div>
          </form>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
            <Link
              to="/tracking?busId=RM-BUS-101"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow hover:bg-sky-300 sm:w-auto"
            >
              <Navigation className="h-4 w-4" /> Launch Eluru → Nuzvid Simulation
            </Link>
            <Link
              to="/vizag"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow hover:bg-emerald-300 sm:w-auto"
            >
              <MapPin className="h-4 w-4" /> Visakhapatnam 42+ Bus Network
            </Link>
            <Link
              to="/duvvada"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-300 px-5 py-2.5 text-sm font-bold text-slate-950 shadow hover:bg-amber-200 sm:w-auto"
            >
              <Bus className="h-4 w-4" /> Duvvada Station Hub
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20 sm:w-auto"
            >
              Passenger Dashboard <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl text-white ${f.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{f.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{f.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Link to="/nearby" className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-300">
            <div>
              <div className="flex items-center gap-2 font-bold text-slate-900"><MapPin className="h-4 w-4 text-emerald-600" /> Nearby Bus Stops</div>
              <p className="mt-1 text-xs text-slate-500">Use passenger GPS to find closest stops</p>
            </div>
            <ArrowRight className="h-4 w-4 text-blue-600" />
          </Link>
          <Link to="/routes" className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-300">
            <div>
              <div className="flex items-center gap-2 font-bold text-slate-900"><Bus className="h-4 w-4 text-blue-600" /> Sample Routes</div>
              <p className="mt-1 text-xs text-slate-500">Eluru → Nuzvid, Vijayawada → Eluru &amp; Guntur</p>
            </div>
            <ArrowRight className="h-4 w-4 text-blue-600" />
          </Link>
          <Link to="/admin" className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-300">
            <div>
              <div className="flex items-center gap-2 font-bold text-slate-900"><Sliders className="h-4 w-4 text-indigo-600" /> Admin Control</div>
              <p className="mt-1 text-xs text-slate-500">Manage buses, stops, routes &amp; delays</p>
            </div>
            <ArrowRight className="h-4 w-4 text-blue-600" />
          </Link>
        </div>
      </section>
    </div>
  );
}
