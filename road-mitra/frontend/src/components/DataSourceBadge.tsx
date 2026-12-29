import React from "react";
import { Radio, Clock, Sparkles, CheckCircle2 } from "lucide-react";

export function DataSourceBadge({
  type,
  className = "",
}: {
  type: "SIMULATED" | "PREDICTED" | "SCHEDULED" | "VERIFIED";
  className?: string;
}) {
  if (type === "SIMULATED") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ${className}`}
      >
        <Radio className="h-3 w-3" /> SIMULATED
      </span>
    );
  }
  if (type === "PREDICTED") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 ${className}`}
      >
        <Sparkles className="h-3 w-3" /> PREDICTED ETA
      </span>
    );
  }
  if (type === "VERIFIED") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ${className}`}
      >
        <CheckCircle2 className="h-3 w-3" /> VERIFIED
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 ${className}`}
    >
      <Clock className="h-3 w-3" /> SCHEDULED
    </span>
  );
}
