import React, { useEffect } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import type { PredictedEtaDTO } from "../types";

const DEFAULT_CENTER: [number, number] = [16.75, 80.97]; // Eluru -> Nuzvid corridor

function makeSimBusIcon(bearing: number, delayed: boolean) {
  const color = delayed ? "#d97706" : "#2563eb";
  return L.divIcon({
    className: "",
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    html: `<div style="width:38px;height:38px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 6px 16px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;color:#fff;font-size:15px;font-weight:800;transform:rotate(${bearing}deg)">▲</div>`,
  });
}

function FitBounds({ stops }: { stops: Array<{ latitude: number; longitude: number }> }) {
  const map = useMap();
  useEffect(() => {
    if (stops.length > 1) {
      map.fitBounds(
        L.latLngBounds(stops.map((s) => [s.latitude, s.longitude] as [number, number])),
        { padding: [45, 45] },
      );
    } else if (stops.length === 1) {
      map.setView([stops[0].latitude, stops[0].longitude], 12);
    }
  }, [stops.map((s) => `${s.latitude},${s.longitude}`).join("|"), map]);
  return null;
}

export function RoadMitraMap({
  stops,
  busPosition,
  busName,
  bearing = 0,
  delayed = false,
  passengerLocation,
}: {
  stops: PredictedEtaDTO[] | Array<{ stop_id: string; stop_name: string; latitude: number; longitude: number; scheduled_arrival?: string; predicted_arrival?: string; status?: string }>;
  busPosition?: { lat: number; lon: number } | null;
  busName?: string;
  bearing?: number;
  delayed?: boolean;
  passengerLocation?: { lat: number; lon: number } | null;
}) {
  const poly: Array<[number, number]> = stops.map((s) => [s.latitude, s.longitude]);

  return (
    <MapContainer center={DEFAULT_CENTER} zoom={11} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds stops={stops} />

      {poly.length > 1 && <Polyline positions={poly} pathOptions={{ color: "#1d4ed8", weight: 5, opacity: 0.8 }} />}

      {stops.map((s, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === stops.length - 1;
        const passed = "status" in s && s.status === "PASSED";
        return (
          <CircleMarker
            key={s.stop_id}
            center={[s.latitude, s.longitude]}
            radius={isFirst || isLast ? 9 : 6}
            pathOptions={{
              color: "#fff",
              weight: 2,
              fillColor: isFirst ? "#2563eb" : isLast ? "#059669" : passed ? "#64748b" : "#0ea5e9",
              fillOpacity: 1,
            }}
          >
            <Popup>
              <div className="text-xs">
                <div className="font-bold text-slate-900">{s.stop_name}</div>
                {"scheduled_arrival" in s && s.scheduled_arrival && (
                  <div className="text-slate-600">Scheduled: {s.scheduled_arrival}</div>
                )}
                {"predicted_arrival" in s && s.predicted_arrival && (
                  <div className="font-semibold text-indigo-700">Predicted: {s.predicted_arrival}</div>
                )}
              </div>
            </Popup>
          </CircleMarker>
        );
      })}

      {passengerLocation && (
        <CircleMarker
          center={[passengerLocation.lat, passengerLocation.lon]}
          radius={8}
          pathOptions={{ color: "#fff", weight: 2.5, fillColor: "#10b981", fillOpacity: 1 }}
        >
          <Popup>
            <div className="text-xs font-bold text-emerald-700">Your Location (Passenger GPS)</div>
          </Popup>
        </CircleMarker>
      )}

      {busPosition && (
        <Marker position={[busPosition.lat, busPosition.lon]} icon={makeSimBusIcon(bearing, delayed)}>
          <Popup>
            <div className="text-xs">
              <div className="font-bold text-blue-700">{busName ?? "Simulated Bus"}</div>
              <div className="mt-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                SIMULATED – NOT ACTUAL GPS
              </div>
            </div>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
