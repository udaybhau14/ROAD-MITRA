import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { apiLimiter } from "./middleware/rateLimit.js";
import { AppDependencies, createApiRouter } from "./routes/index.js";

export function createExpressApp(deps: AppDependencies) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        const allowed = env.FRONTEND_URL.split(",").map((s) => s.trim());
        if (allowed.includes(origin) || env.NODE_ENV === "development") {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  if (env.NODE_ENV !== "test") {
    app.use(morgan("tiny"));
  }
  app.use("/api", apiLimiter, createApiRouter(deps));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
