import type {
  FeedStatusDTO,
  HealthResponse,
  JourneySearchResponse,
  RouteDTO,
  StopDTO,
  VehiclePositionDTO,
} from "../types/transit";

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: string }).error || `Request failed (HTTP ${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  health: () => request<HealthResponse>("/api/health"),

  searchStops: (q: string, limit = 10) =>
    request<{ ok: boolean; data: StopDTO[] }>(`/api/stops/search?q=${encodeURIComponent(q)}&limit=${limit}`),

  nearbyStops: (lat: number, lon: number, radiusKm = 5) =>
    request<{ ok: boolean; count: number; data: StopDTO[] }>(
      `/api/stops/nearby?lat=${lat}&lon=${lon}&radiusKm=${radiusKm}`,
    ),

  routes: (params?: { q?: string; category?: string; limit?: number; offset?: number }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.category) sp.set("category", params.category);
    if (params?.limit) sp.set("limit", String(params.limit));
    if (params?.offset) sp.set("offset", String(params.offset));
    return request<{ ok: boolean; count: number; categories: string[]; data: RouteDTO[] }>(
      `/api/routes?${sp.toString()}`,
    );
  },

  routeDetail: (id: string) =>
    request<{
      ok: boolean;
      data: {
        route: RouteDTO;
        tripCount: number;
        trips: Array<{ id: string; headsign: string | null; shortName: string | null }>;
        stops: Array<{
          stopId: string;
          stopName: string;
          stopSequence: number;
          lat: number;
          lon: number;
          arrival: string | null;
          departure: string | null;
        }>;
        shape: Array<[number, number]>;
      };
    }>(`/api/routes/${encodeURIComponent(id)}`),

  searchJourneys: (params: {
    from: string;
    to: string;
    date?: string;
    timePreference?: string;
    busType?: string;
    onlyLive?: boolean;
    onlyWithUpdates?: boolean;
    upcomingOnly?: boolean;
  }) => {
    const sp = new URLSearchParams({ from: params.from, to: params.to });
    if (params.date) sp.set("date", params.date);
    if (params.timePreference) sp.set("timePreference", params.timePreference);
    if (params.busType) sp.set("busType", params.busType);
    if (params.onlyLive) sp.set("onlyLive", "true");
    if (params.onlyWithUpdates) sp.set("onlyWithUpdates", "true");
    if (params.upcomingOnly) sp.set("upcomingOnly", "true");
    return request<JourneySearchResponse>(`/api/journeys/search?${sp.toString()}`);
  },

  nextBuses: (from: string, to: string, date?: string) => {
    const sp = new URLSearchParams({ from, to, limit: "5" });
    if (date) sp.set("date", date);
    return request<JourneySearchResponse>(`/api/buses/next?${sp.toString()}`);
  },

  busDetail: (id: string) =>
    request<{
      ok: boolean;
      data: {
        vehicle: VehiclePositionDTO | null;
        trip: { id: string; routeId: string; headsign: string | null; shortName: string | null } | null;
        route: RouteDTO | null;
        stops: Array<{
          stopId: string;
          stopName: string;
          stopSequence: number;
          lat: number;
          lon: number;
          arrival: string | null;
          departure: string | null;
        }>;
        shape: Array<[number, number]>;
        feedStatus: FeedStatusDTO;
      };
    }>(`/api/buses/${encodeURIComponent(id)}`),

  trackingVehicles: (params?: { q?: string; routeId?: string; tripId?: string; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.routeId) sp.set("routeId", params.routeId);
    if (params?.tripId) sp.set("tripId", params.tripId);
    if (params?.limit) sp.set("limit", String(params.limit));
    return request<{ ok: boolean; feedStatus: FeedStatusDTO; count: number; data: VehiclePositionDTO[] }>(
      `/api/tracking/vehicles?${sp.toString()}`,
    );
  },

  assistantHealth: () =>
    request<{
      ok: boolean;
      openaiConfigured: boolean;
      mode: "openai" | "deterministic-fallback";
      supportedLanguages: string[];
      tools: string[];
    }>("/api/assistant/health"),

  assistantChat: (payload: {
    message: string;
    language?: "en" | "te";
    history?: Array<{ role: "user" | "assistant"; content: string }>;
    userLocation?: { lat: number; lon: number };
    selectedBusId?: string;
    viaVoice?: boolean;
  }) => {
    const endpoint = payload.viaVoice ? "/api/assistant/voice" : "/api/assistant/chat";
    return request<{
      ok: boolean;
      reply: string;
      language: "en" | "te";
      ttsLang: string;
      intent: string;
      mode: "openai" | "deterministic-fallback";
      toolsUsed: string[];
      data: Record<string, unknown> | null;
      openaiAvailable: boolean;
    }>(endpoint, {
      method: "POST",
      body: JSON.stringify({
        message: payload.message,
        transcript: payload.viaVoice ? payload.message : undefined,
        language: payload.language,
        history: payload.history,
        userLocation: payload.userLocation,
        selectedBusId: payload.selectedBusId,
      }),
    });
  },
};
