import { PrismaClient } from "@prisma/client";
import { env } from "../src/config/env.js";
import { importGtfsIntoPostgres } from "../src/services/gtfs/importer.js";
import { parseGtfsSource } from "../src/services/gtfs/parser.js";
import { logInfo } from "../src/utils/logger.js";

/**
 * Parses the local GTFS zip/directory and imports it idempotently into PostgreSQL.
 * Usage: npm run gtfs:import [-- /path/to/apsrtc-gtfs.zip]
 */
async function main() {
  const inputPath = process.argv[2] || env.gtfsLocalResolvedPath;
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. Configure backend/.env before importing into PostgreSQL.");
  }

  logInfo("Starting GTFS -> PostgreSQL import", { inputPath });
  const feed = parseGtfsSource(inputPath);
  const prisma = new PrismaClient();
  try {
    await prisma.$connect();
    await importGtfsIntoPostgres(prisma, feed);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
