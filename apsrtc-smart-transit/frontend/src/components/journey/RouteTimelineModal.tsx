import React from "react";
import { X, MapPin, Clock } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { JourneyServiceDTO } from "../../types/transit";
import { StatusBadge } from "../common/StatusBadge";

export function RouteTimelineModal({
  service,
  onClose,
}: {
  service: JourneyServiceDTO | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {service && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-slate-200 bg-[#0a2240] px-5 py-4 text-white">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-white/15 px-2 py-0.5 text-xs font-semibold">
                    {service.category}
                  </span>
                  <StatusBadge freshness={service.freshness} status={service.status} />
                </div>
                <h3 className="mt-1.5 text-lg font-bold">{service.serviceName}</h3>
                <p className="text-xs text-blue-200">
                  {service.boardingStop.name} → {service.alightingStop.name} ({service.intermediateStops.length} stops)
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-blue-100 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div className="relative ml-3 border-l-2 border-blue-200 pl-6">
                {service.intermediateStops.map((stop, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === service.intermediateStops.length - 1;
                  return (
                    <div key={`${stop.stopId}-${stop.stopSequence}`} className="relative pb-5 last:pb-0">
                      <span
                        className={`absolute -left-[31px] top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white shadow ${
                          isFirst
                            ? "bg-blue-600"
                            : isLast
                              ? "bg-emerald-600"
                              : "bg-slate-400"
                        }`}
                      />
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {stop.stopName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Stop #{stop.stopSequence} • ID {stop.stopId}
                          </div>
                        </div>
                        <div className="text-right text-xs font-semibold text-slate-700">
                          <div className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-blue-600" />
                            {stop.expectedDeparture ?? stop.expectedArrival ?? "—"}
                          </div>
                          {stop.delaySeconds !== null && stop.delaySeconds !== 0 && (
                            <div className="text-[10px] font-medium text-amber-700">
                              {stop.delaySeconds > 0
                                ? `+${Math.round(stop.delaySeconds / 60)}m delay`
                                : `${Math.round(stop.delaySeconds / 60)}m early`}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
