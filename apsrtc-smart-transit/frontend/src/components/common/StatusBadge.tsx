import React from "react";
import { Radio, Clock, AlertTriangle, HelpCircle, CheckCircle2, XCircle } from "lucide-react";
import type { DataFreshness } from "../../types/transit";
import { cn } from "../../utils/format";

export function StatusBadge({
  freshness,
  status,
  className,
}: {
  freshness?: DataFreshness;
  status?: "SCHEDULED" | "ON_TIME" | "DELAYED" | "CANCELLED";
  className?: string;
}) {
  if (status === "CANCELLED") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700",
          className,
        )}
      >
        <XCircle className="h-3 w-3" /> CANCELLED
      </span>
    );
  }
  if (status === "DELAYED") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800",
          className,
        )}
      >
        <AlertTriangle className="h-3 w-3" /> DELAYED
      </span>
    );
  }
  if (freshness === "LIVE") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700",
          className,
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
        LIVE GPS
      </span>
    );
  }
  if (freshness === "ESTIMATED") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700",
          className,
        )}
      >
        <Radio className="h-3 w-3" /> ESTIMATED
      </span>
    );
  }
  if (freshness === "STALE") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700",
          className,
        )}
      >
        <AlertTriangle className="h-3 w-3" /> LAST KNOWN
      </span>
    );
  }
  if (freshness === "UNAVAILABLE") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600",
          className,
        )}
      >
        <HelpCircle className="h-3 w-3" /> UNAVAILABLE
      </span>
    );
  }
  if (status === "ON_TIME") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700",
          className,
        )}
      >
        <CheckCircle2 className="h-3 w-3" /> ON TIME
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700",
        className,
      )}
    >
      <Clock className="h-3 w-3" /> SCHEDULED
    </span>
  );
}
