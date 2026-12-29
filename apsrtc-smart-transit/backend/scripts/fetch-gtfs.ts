import fs from "fs";
import path from "path";
import { env } from "../src/config/env.js";
import { logInfo } from "../src/utils/logger.js";

/**
 * Downloads the real APSRTC GTFS static zip from reclaimchennai/apsrtc.
 * Usage: npm run gtfs:fetch
 */
async function main() {
  const url = env.GTFS_STATIC_SOURCE;
  const outPath = env.gtfsLocalResolvedPath;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  logInfo("Downloading APSRTC GTFS dataset...", { url, outPath });
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) {
    throw new Error(`Download failed: HTTP ${res.status} ${res.statusText}`);
  }
  const arrayBuf = await res.arrayBuffer();
  const buf = Buffer.from(arrayBuf);
  fs.writeFileSync(outPath, buf);
  logInfo("Saved APSRTC GTFS archive", { bytes: buf.length, outPath });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
