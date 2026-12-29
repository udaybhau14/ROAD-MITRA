import React from "react";
import { ArrowRight, Clock, MapPin, Navigation, Route as RouteIcon, AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";
import type { JourneyServiceDTO } from "../../types/transit";
import { formatCountdown, formatDuration, formatRelativeAge } from "../../utils/format";
import { StatusBadge } from "../common/StatusBadge";

export function BusResultCard({
  service,
  onViewRoute,
}: {
  service: JourneyServiceDTO;
  onViewRoute: (service: JourneyServiceDTO) => void;
}) {
  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        {/* Left: Service identity */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-[#0a2240] px-2.5 py-1 text-xs font-bold text-white">
              {service.category}
            </span>
            {service.serviceNumber && (
              <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">
                #{service.serviceNumber}
              </span>
            )}
            <StatusBadge freshness={service.freshness} status={service.status} />
            {service.delayMinutes !== null && service.delayMinutes !== 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                <AlertTriangle className="h-3 w-3" />
                {service.delayMinutes > 0 ? `+${service.delayMinutes} min late` : `${service.delayMinutes} min early`}
              </span>
            )}
          </div>

          <h3 className="mt-2.5 text-base font-bold text-slate-900">{service.serviceName}</h3>

          {/* Times timeline */}
          <div className="mt-4 flex flex-wrap items-center gap-4 sm:gap-6">
            <div>
              <div className="text-xl font-extrabold tracking-tight text-[#0a2240]">
                {service.expectedDeparture}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-600">
                <MapPin className="h-3 w-3 text-blue-600" />
                {service.boardingStop.name}
              </div>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[11px] font-semibold text-slate-500">
                {formatDuration(service.durationMinutes)}
              </span>
              <div className="my-1 flex items-center gap-1 text-slate-300">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                <span className="h-0.5 w-16 bg-slate-200 sm:w-24" />
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <span className="text-[11px] text-slate-500">
                {service.stopCount} intermediate {service.stopCount === 1 ? "stop" : "stops"}
              </span>
            </div>

            <div>
              <div className="text-xl font-extrabold tracking-tight text-slate-900">
                {service.expectedArrival}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-600">
                <MapPin className="h-3 w-3 text-emerald-600" />
                {service.alightingStop.name}
              </div>
            </div>
          </div>

          {/* Main Intermediate Stops Pill Row */}
          {service.mainStops && service.mainStops.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-slate-500">Main stops:</span>
              {service.mainStops.map((stop) => (
                <span
                  key={stop}
                  className="rounded-full border border-blue-100 bg-blue-50/70 px-2.5 py-0.5 font-medium text-blue-800"
                >
                  {stop}
                </span>
              ))}
            </div>
          )}

          {/* Meta row */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              {formatCountdown(service.minutesUntilDeparture)}
            </span>
            <span>
              Route: {service.originStop.name} → {service.destinationStop.name}
            </span>
            {service.lastUpdated && (
              <span>Updated {formatRelativeAge(service.lastUpdated)}</span>
            )}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
          <Link
            to={`/tracking?tripId=${encodeURIComponent(service.tripId)}${
              service.vehicleId ? `&vehicleId=${encodeURIComponent(service.vehicleId)}` : ""
            }`}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0a2240] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#16447e] sm:flex-none"
          >
            <Navigation className="h-3.5 w-3.5" />
            {service.liveTrackingAvailable ? "Track Live" : "Track Bus"}
          </Link>
          <button
            type="button"
            onClick={() => onViewRoute(service)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 sm:flex-none"
          >
            <RouteIcon className="h-3.5 w-3.5" />
            View Route
          </button>
        </div>
      </div>
    </div>
  );
}
