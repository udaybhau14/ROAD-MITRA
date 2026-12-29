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
    <div className="flex min-h-screen flex-col bg-[#f4f7fb]">
      {/* Transparency Banner */}
      <div className="bg-amber-500 px-4 py-1.5 text-center text-[11px] font-bold tracking-wide text-slate-950">
        <span className="inline-flex items-center gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5" />
          ROAD MITRA SIMULATION MODE: SIMULATED BUS LOCATIONS &amp; SAMPLE SCHEDULES — NOT ACTUAL APSRTC GPS
        </span>
      </div>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-sky-500 text-white shadow-md">
              <Bus className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900">Road Mitra</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">
                Smart Transit Simulator
              </div>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    isActive ? "bg-blue-700 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href="/transit/assistant"
              className="hidden items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-indigo-800 sm:inline-flex"
            >
              AI Voice (EN/తెలుగు)
            </a>
            <NotificationBell />
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open && (
          <nav className="grid grid-cols-2 gap-1.5 border-t border-slate-200 bg-white p-3 lg:hidden">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-3 py-2 text-xs font-semibold ${
                    isActive ? "bg-blue-700 text-white" : "bg-slate-50 text-slate-700"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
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
