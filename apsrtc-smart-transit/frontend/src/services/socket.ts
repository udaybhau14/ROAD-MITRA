import { io, Socket } from "socket.io-client";
import type { FeedStatusDTO, VehiclePositionDTO } from "../types/transit";

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || undefined;

let socket: Socket | null = null;

export function getTrackingSocket(): Socket {
  if (!socket) {
    socket = io(BASE, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      reconnectionDelay: 3000,
    });
  }
  return socket;
}

export interface TrackingSocketPayload {
  status: FeedStatusDTO;
  vehicles: VehiclePositionDTO[];
}
