#!/bin/sh
set -e

PUBLIC_PORT="${PORT:-8080}"
echo "Starting unified ROAD MITRA + APSRTC Smart Transit on port ${PUBLIC_PORT}..."

# 1. Start Road Mitra FastAPI backend (Simulation, Vizag 42+ Network, Duvvada Hub)
(
  cd /app/road-mitra/backend
  exec uvicorn app.main:app --host 127.0.0.1 --port 8001
) &

# 2. Fetch real APSRTC GTFS archive (if missing) and start APSRTC Node backend
#    Runs in low-memory mode (shapes.txt skipped unless GTFS_LOAD_SHAPES=true)
#    and auto-restarts if the process ever exits unexpectedly.
(
  cd /app/apsrtc-smart-transit/backend
  GTFS_FILE="/app/apsrtc-smart-transit/backend/data/apsrtc-gtfs.zip"
  GTFS_URL="${GTFS_STATIC_SOURCE:-https://github.com/reclaimchennai/apsrtc/raw/main/data/apsrtc-gtfs.zip}"
  mkdir -p /app/apsrtc-smart-transit/backend/data
  if [ ! -f "$GTFS_FILE" ] && [ -z "$DATABASE_URL" ]; then
    echo "Downloading APSRTC GTFS archive..."
    curl -fsSL "$GTFS_URL" -o "$GTFS_FILE" || echo "WARN: Could not download GTFS zip; continuing in empty mode."
  fi
  export PORT=4000
  export NODE_ENV=production
  export GTFS_LOAD_SHAPES="${GTFS_LOAD_SHAPES:-false}"
  while true; do
    node --max-old-space-size=384 dist/server.js
    echo "WARN: APSRTC Node backend exited; restarting in 3s..."
    sleep 3
  done
) &

# 3. Render Nginx config with Railway's dynamic $PORT and start in foreground
export PORT="$PUBLIC_PORT"
envsubst '${PORT}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf
exec nginx -g 'daemon off;'
