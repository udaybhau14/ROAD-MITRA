import { io, Socket } from "socket.io-client";
import type { FeedStatusDTO, VehiclePositionDTO } from "../types/transit";

const RAW_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "";
const IS_FULL_URL = /^https?:\/\//i.test(RAW_BASE);
const SOCKET_ORIGIN = IS_FULL_URL ? RAW_BASE : undefined;
const SOCKET_PATH = IS_FULL_URL ? "/socket.io" : `${RAW_BASE}/socket.io`;

let socket: Socket | null = null;

export function getTrackingSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_ORIGIN, {
      path: SOCKET_PATH,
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
