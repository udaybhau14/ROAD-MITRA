import React, { useEffect } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";

export interface DuvvadaMapStop {
  stop_id: string;
  stop_name: string;
  stop_sequence: number;
  latitude: number;
  longitude: number;
  role: "START" | "INTERMEDIATE" | "DESTINATION" | "INTERCHANGE";
  leg_distance_km?: number;
}

export interface DuvvadaMapVillage {
  id: string;
  name: string;
  lat: number;
  lon: number;
  distance_from_duvvada_km: number;
  connectivity: string;
}

export interface DuvvadaMapLandmark {
  id: string;
  name: string;
  category: string;
  lat: number;
  lon: number;
  nearest_stop: string;
  walk_km: number;
}

export interface DuvvadaLiveVehicle {
  vehicleId: string;
  vehicleLabel?: string | null;
  routeName?: string | null;
  lat: number;
  lon: number;
  distance_from_duvvada_km: number;
  tracking_type: string;
}

const CENTER: [number, number] = [17.7058, 83.1538];

function makeStopIcon(seq: number, role: DuvvadaMapStop["role"]) {
  const color =
    role === "START"
      ? "#16a34a" // Green
      : role === "DESTINATION"
        ? "#dc2626" // Red
        : role === "INTERCHANGE"
          ? "#7c3aed" // Purple interchange
          : "#2563eb"; // Blue intermediate
  const size = role === "START" || role === "DESTINATION" ? 30 : 24;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:800;">${seq}</div>`,
  });
}

function makeBusIcon() {
  return L.divIcon({
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;border-radius:50%;background:#059669;border:2.5px solid #fff;box-shadow:0 0 0 4px rgba(5,150,105,0.25);display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:800;">B</div>`,
  });
}

function AutoFit({ stops }: { stops: DuvvadaMapStop[] }) {
  const map = useMap();
  useEffect(() => {
    if (stops.length > 1) {
      map.fitBounds(
        L.latLngBounds(stops.map((s) => [s.latitude, s.longitude] as [number, number])),
        { padding: [45, 45] },
      );
    }
  }, [stops.map((s) => s.stop_id).join(","), map]);
  return null;
}

export function DuvvadaMap({
  stops,
  villages = [],
  landmarks = [],
  liveVehicles = [],
}: {
  stops: DuvvadaMapStop[];
  villages?: DuvvadaMapVillage[];
  landmarks?: DuvvadaMapLandmark[];
  liveVehicles?: DuvvadaLiveVehicle[];
}) {
  const poly = stops.map((s) => [s.latitude, s.longitude] as [number, number]);

  return (
    <MapContainer center={CENTER} zoom={12} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <AutoFit stops={stops} />

      {poly.length > 1 && <Polyline positions={poly} pathOptions={{ color: "#1d4ed8", weight: 5, opacity: 0.85 }} />}

      {/* Nearby Villages (Teal markers) */}
      {villages.map((v) => (
        <CircleMarker
          key={v.id}
          center={[v.lat, v.lon]}
          radius={6}
          pathOptions={{ color: "#fff", weight: 2, fillColor: "#0d9488", fillOpacity: 0.9 }}
        >
          <Popup>
            <div className="text-xs">
              <div className="font-bold text-teal-800">{v.name} (Village/Locality)</div>
              <div>{v.distance_from_duvvada_km} km from Duvvada • {v.connectivity}</div>
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {/* Important Landmarks (Orange markers) */}
      {landmarks.map((lm) => (
        <CircleMarker
          key={lm.id}
          center={[lm.lat, lm.lon]}
          radius={7}
          pathOptions={{ color: "#fff", weight: 2, fillColor: "#ea580c", fillOpacity: 0.95 }}
        >
          <Popup>
            <div className="text-xs">
              <div className="font-bold text-orange-800">{lm.name}</div>
              <div>{lm.category} • Nearest: {lm.nearest_stop} ({lm.walk_km} km)</div>
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {/* Ordered Route Stops (Green = Start, Blue = Intermediate, Purple = Interchange, Red = End) */}
      {stops.map((s) => (
        <Marker key={`${s.stop_id}-${s.stop_sequence}`} position={[s.latitude, s.longitude]} icon={makeStopIcon(s.stop_sequence, s.role)}>
          <Popup>
            <div className="text-xs">
              <div className="font-bold text-slate-900">
                #{s.stop_sequence} {s.stop_name}
              </div>
              <div className="text-[11px] font-semibold text-blue-700">{s.role}</div>
              {typeof s.leg_distance_km === "number" && s.leg_distance_km > 0 && (
                <div className="text-slate-500">Leg from previous: {s.leg_distance_km} km</div>
              )}
            </div>
          </Popup>
        </Marker>
      ))}

      {/* Real Live GPS Vehicles near Duvvada */}
      {liveVehicles.map((v) => (
        <Marker key={v.vehicleId} position={[v.lat, v.lon]} icon={makeBusIcon()}>
          <Popup>
            <div className="text-xs">
              <div className="font-bold text-emerald-700">{v.vehicleLabel ?? v.vehicleId}</div>
              <div>{v.routeName ?? "APSRTC Live Service"}</div>
              <div className="text-[10px] font-bold text-emerald-800">LIVE GPS • {v.distance_from_duvvada_km} km from Duvvada</div>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
