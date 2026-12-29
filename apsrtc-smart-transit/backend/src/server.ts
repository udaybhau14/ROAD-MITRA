import http from "http";
import net from "net";
import { Server as SocketIOServer } from "socket.io";
import { createExpressApp } from "./app.js";
import { env } from "./config/env.js";
import { AssistantService } from "./services/assistant/assistantService.js";
import { TransitStore } from "./services/gtfs/store.js";
import { JourneyService } from "./services/journey/journeyService.js";
import { TrackingService } from "./services/tracking/trackingService.js";
import { logError, logInfo } from "./utils/logger.js";

function checkPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once("error", () => resolve(false));
    tester.once("listening", () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port);
  });
}

async function bootstrap() {
  const available = await checkPortAvailable(env.PORT);
  if (!available) {
    logError(
      `Port ${env.PORT} is already in use. Another APSRTC backend instance is already running at http://localhost:${env.PORT}. Stop that process or set a different PORT in backend/.env.`,
    );
    process.exit(1);
  }

  const store = new TransitStore();
  const summary = await store.initialize();
  logInfo("TransitStore initialized", summary as unknown as Record<string, unknown>);

  const tracking = new TrackingService(store);
  const journey = new JourneyService(store, tracking);
  const assistant = new AssistantService(store, journey, tracking);

  const app = createExpressApp({ store, tracking, journey, assistant });
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: env.NODE_ENV === "development" ? true : env.FRONTEND_URL.split(",").map((s) => s.trim()),
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    logInfo("WebSocket client connected", { id: socket.id });
    socket.emit("tracking:update", {
      status: tracking.getFeedStatus(),
      vehicles: tracking.getVehicles({ limit: 500 }),
    });
    socket.on("disconnect", () => {
      logInfo("WebSocket client disconnected", { id: socket.id });
    });
  });

  tracking.on("update", (payload) => {
    io.emit("tracking:update", payload);
  });

  let pollTimer: NodeJS.Timeout | null = null;

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      logError(
        `Port ${env.PORT} is already in use. Stop the existing server or change PORT in backend/.env.`,
      );
    } else {
      logError("HTTP server error", err);
    }
    if (pollTimer) clearInterval(pollTimer);
    void store.disconnect().finally(() => process.exit(1));
  });

  server.listen(env.PORT, () => {
    logInfo(`APSRTC Smart Transit backend running on http://localhost:${env.PORT}`);
    // Only start GTFS-Realtime polling once the server is successfully bound
    if (env.GTFS_RT_ENABLED) {
      void tracking.pollOnce();
      pollTimer = setInterval(() => {
        void tracking.pollOnce();
      }, env.GTFS_RT_POLL_INTERVAL_MS);
      pollTimer.unref();
    }
  });

  const shutdown = async () => {
    logInfo("Shutting down server...");
    if (pollTimer) clearInterval(pollTimer);
    io.close();
    server.close();
    await store.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
