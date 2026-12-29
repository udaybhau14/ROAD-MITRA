import React, { useEffect, useRef, useState } from "react";
import { MapPin, Loader2 } from "lucide-react";
import { api } from "../../services/api";
import type { StopDTO } from "../../types/transit";
import { cn } from "../../utils/format";

interface StationAutocompleteProps {
  label?: string;
  placeholder: string;
  value: string;
  onChange: (val: string) => void;
  className?: string;
  inputClassName?: string;
  id?: string;
}

const QUICK_SUGGESTIONS = [
  "Vijayawada",
  "Guntur",
  "Mangalagiri",
  "Visakhapatnam",
  "Tirupati",
  "Nellore",
  "Hyderabad",
  "Kurnool",
];

export function StationAutocomplete({
  label,
  placeholder,
  value,
  onChange,
  className,
  inputClassName,
  id,
}: StationAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<StopDTO[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    const q = value.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .searchStops(q, 8)
        .then((res) => setResults(res.data))
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [value, open]);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
          {label}
        </label>
      )}
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600" />
        <input
          id={id}
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className={cn(
            "w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-9 text-sm font-medium text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20",
            inputClassName,
          )}
        />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          {results.length > 0 ? (
            results.map((stop) => (
              <button
                key={stop.id}
                type="button"
                onClick={() => {
                  onChange(stop.name);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-blue-50"
              >
                <MapPin className="h-4 w-4 shrink-0 text-blue-600" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-slate-900">{stop.name}</div>
                  <div className="truncate text-xs text-slate-500">
                    ID: {stop.id}
                    {stop.code ? ` • Code: ${stop.code}` : ""}
                  </div>
                </div>
              </button>
            ))
          ) : value.trim().length < 2 ? (
            <div>
              <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Suggested stations
              </div>
              {QUICK_SUGGESTIONS.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    onChange(name);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-blue-50"
                >
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>{name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="px-3 py-3 text-center text-xs text-slate-500">
              {loading ? "Searching stations..." : "No matching GTFS stop found. You can still submit this name."}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
