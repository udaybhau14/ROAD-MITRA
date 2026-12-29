import dotenv from "dotenv";
import path from "path";
import { z } from "zod";

dotenv.config();

const EnvSchema = z.object({
  DATABASE_URL: z.string().optional().default(""),
  OPENAI_API_KEY: z.string().optional().default(""),
  OPENAI_MODEL: z.string().optional().default("gpt-4o-mini"),
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  FRONTEND_URL: z.string().optional().default("http://localhost:5173"),
  GTFS_STATIC_SOURCE: z
    .string()
    .optional()
    .default("https://github.com/reclaimchennai/apsrtc/raw/main/data/apsrtc-gtfs.zip"),
  GTFS_LOCAL_PATH: z.string().optional().default("./data/apsrtc-gtfs.zip"),
  GTFS_REALTIME_SOURCE: z
    .string()
    .optional()
    .default("https://maps.reclaim.city/apsrtc/rt/vehicle_positions.json"),
  GTFS_RT_TRIP_UPDATES_URL: z
    .string()
    .optional()
    .default("https://maps.reclaim.city/apsrtc/rt/trip_updates.json"),
  GTFS_RT_STATUS_URL: z
    .string()
    .optional()
    .default("https://maps.reclaim.city/apsrtc/rt/status.json"),
  GTFS_RT_POLL_INTERVAL_MS: z.coerce.number().int().min(10000).default(20000),
  GTFS_RT_MAX_STALE_SECONDS: z.coerce.number().int().min(30).default(300),
  GTFS_RT_ENABLED: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v.toLowerCase() !== "false"),
  TRANSIT_TIMEZONE: z.string().optional().default("Asia/Kolkata"),
});

const parsed = EnvSchema.parse(process.env);

export const env = {
  ...parsed,
  gtfsLocalResolvedPath: path.isAbsolute(parsed.GTFS_LOCAL_PATH)
    ? parsed.GTFS_LOCAL_PATH
    : path.resolve(process.cwd(), parsed.GTFS_LOCAL_PATH),
};
