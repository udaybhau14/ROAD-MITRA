import React, { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Bus, Menu, X, AlertTriangle } from "lucide-react";
import { NotificationBell } from "./NotificationBell";

const LINKS = [
  { to: "/", label: "Home" },
  { to: "/vizag", label: "Vizag Network" },
  { to: "/duvvada", label: "Duvvada Hub" },
  { to: "/dashboard", label: "Dashboard" },
  { to: "/search", label: "Search Buses" },
  { to: "/nearby", label: "Nearby Stops" },
  { to: "/tracking", label: "Live Simulation" },
  { to: "/routes", label: "Routes" },
  { to: "/admin", label: "Admin" },
  { to: "/about", label: "About" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-[#f4f7fb]">
      {/* Transparency Banner */}
      <div className="bg-amber-500 px-3 py-1.5 text-center text-[10px] font-bold leading-snug tracking-wide text-slate-950 sm:px-4 sm:text-[11px]">
        <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>ROAD MITRA SIMULATION MODE: SIMULATED BUS LOCATIONS &amp; SAMPLE SCHEDULES — NOT ACTUAL APSRTC GPS</span>
        </span>
      </div>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-6 lg:px-8">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-sky-500 text-white shadow-md sm:h-10 sm:w-10">
              <Bus className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold leading-tight text-slate-900">Road Mitra</div>
              <div className="hidden text-[10px] font-semibold uppercase tracking-wider text-blue-600 sm:block">
                Smart Transit Simulator
              </div>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 xl:flex">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                    isActive ? "bg-blue-700 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <a
              href="/transit/assistant"
              className="hidden items-center gap-1 whitespace-nowrap rounded-lg bg-indigo-700 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-indigo-800 sm:inline-flex"
            >
              AI Voice (EN/తెలుగు)
            </a>
            <NotificationBell />
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 xl:hidden"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open && (
          <nav className="grid grid-cols-2 gap-1.5 border-t border-slate-200 bg-white p-3 sm:grid-cols-3 xl:hidden">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-3 py-2.5 text-center text-xs font-semibold ${
                    isActive ? "bg-blue-700 text-white" : "bg-slate-50 text-slate-700"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
            <a
              href="/transit/assistant"
              onClick={() => setOpen(false)}
              className="col-span-2 rounded-xl bg-indigo-700 px-3 py-2.5 text-center text-xs font-bold text-white sm:col-span-3"
            >
              AI Voice Assistant (EN / తెలుగు)
            </a>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-14 border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <strong>Road Mitra</strong> — BTech Final-Year Smart Transport Simulation &amp; Dynamic ETA Prediction System (Sample Demonstration Data).
      </footer>
    </div>
  );
}
