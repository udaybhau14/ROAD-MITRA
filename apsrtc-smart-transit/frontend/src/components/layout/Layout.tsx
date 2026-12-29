import React, { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import { Bus, Mic, Menu, X, Compass, Radio, Clock, MapPin, HelpCircle, Home } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../../utils/format";
import { AssistantPanel } from "../assistant/AssistantPanel";

const NAV_ITEMS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/plan", label: "Plan Journey", icon: Compass },
  { to: "/tracking", label: "Live Tracking", icon: Radio },
  { to: "/timetable", label: "Timetable", icon: Clock },
  { to: "/nearby", label: "Nearby Stops", icon: MapPin },
  { to: "/assistant", label: "AI Assistant", icon: Mic },
  { to: "/about", label: "Help", icon: HelpCircle },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-[#f4f7fb]">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#061529] to-[#1d5bd6] text-white shadow-md">
              <Bus className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-extrabold tracking-tight text-[#0a2240]">
                APSRTC Smart Transit
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-500">
                AI Transport &amp; Voice
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  cn(
                    "rounded-lg px-3 py-2 text-sm font-medium transition",
                    isActive
                      ? "bg-[#0a2240] text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0a2240] to-[#1d5bd6] px-3.5 py-2 text-xs font-semibold text-white shadow-md transition hover:brightness-110 sm:text-sm"
            >
              <Mic className="h-4 w-4" />
              <span className="hidden sm:inline">Ask AI Voice</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.nav
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-slate-200 bg-white lg:hidden"
            >
              <div className="grid grid-cols-2 gap-1.5 p-3">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === "/"}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          "flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                          isActive ? "bg-[#0a2240] text-white" : "bg-slate-50 text-slate-700 hover:bg-slate-100",
                        )
                      }
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </NavLink>
                  );
                })}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="mt-16 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Bus className="h-4 w-4 text-[#0a2240]" />
            <span>
              <strong className="text-slate-700">APSRTC Smart Transit</strong> — Transparent public transport data powered by GTFS &amp; GTFS-RT.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://github.com/reclaimchennai/apsrtc"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#0a2240] hover:underline"
            >
              Open GTFS Source
            </a>
            <a
              href="https://www.apsrtconline.in/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#0a2240] hover:underline"
            >
              Official APSRTC Portal
            </a>
            <Link to="/about" className="hover:text-[#0a2240] hover:underline">
              Data Freshness &amp; Help
            </Link>
          </div>
        </div>
      </footer>

      {/* Floating Voice Assistant Trigger */}
      {!drawerOpen && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open APSRTC Smart Assistant"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#0a2240] to-[#1d5bd6] text-white shadow-2xl ring-4 ring-blue-500/20 transition hover:scale-105"
        >
          <Mic className="h-6 w-6" />
        </button>
      )}

      {/* Floating Assistant Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-x-3 bottom-3 z-50 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-full sm:max-w-md"
          >
            <div className="relative">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close assistant"
                className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/90 text-white shadow-lg hover:bg-slate-700 sm:-right-2 sm:-top-3 sm:bg-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
              <AssistantPanel compact />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
