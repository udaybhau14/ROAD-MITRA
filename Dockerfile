# Unified single-service Dockerfile for Railway
# Serves:
#   /                 -> Road Mitra React UI (Simulation, Vizag Network, Duvvada Hub)
#   /api/*            -> Road Mitra FastAPI backend (127.0.0.1:8001)
#   /docs             -> FastAPI Swagger docs
#   /transit/         -> APSRTC Smart Transit React UI (GTFS + EN/TE Voice Assistant)
#   /transit/api/*    -> APSRTC Express backend (127.0.0.1:4000)
#   /transit/socket.io/ -> Socket.IO live GPS updates

# ── Stage 1: Build Road Mitra Frontend ───────────────────────────────────────
FROM node:22-slim AS build-road-mitra-fe
WORKDIR /src
COPY road-mitra/frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY road-mitra/frontend/ ./
ENV VITE_API_URL=""
RUN npm run build

# ── Stage 2: Build APSRTC Smart Transit Frontend ─────────────────────────────
FROM node:22-slim AS build-apsrtc-fe
WORKDIR /src
COPY apsrtc-smart-transit/frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY apsrtc-smart-transit/frontend/ ./
ENV VITE_BASE_PATH="/transit/"
ENV VITE_API_URL="/transit"
RUN npm run build

# ── Stage 3: Build APSRTC Smart Transit Backend (glibc matches python-slim) ──
FROM node:22-slim AS build-apsrtc-be
WORKDIR /src
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY apsrtc-smart-transit/backend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY apsrtc-smart-transit/backend/prisma ./prisma
RUN npx prisma generate
COPY apsrtc-smart-transit/backend/tsconfig.json ./
COPY apsrtc-smart-transit/backend/src ./src
RUN npm run build
RUN npm prune --omit=dev

# ── Stage 4: Unified Runtime (Python 3.12 + Node 22 + Nginx) ─────────────────
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

RUN apt-get update && apt-get install -y --no-install-recommends \
      nginx \
      gettext-base \
      curl \
      ca-certificates \
      openssl \
      libstdc++6 \
    && rm -rf /var/lib/apt/lists/*

# Install Node 22 runtime binary directly from Stage 3 (keeps image small & fast)
COPY --from=build-apsrtc-be /usr/local/bin/node /usr/local/bin/node

# Road Mitra FastAPI backend
WORKDIR /app/road-mitra/backend
COPY road-mitra/backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY road-mitra/backend/app ./app

# APSRTC Smart Transit Node backend
WORKDIR /app/apsrtc-smart-transit/backend
COPY --from=build-apsrtc-be /src/package.json ./
COPY --from=build-apsrtc-be /src/node_modules ./node_modules
COPY --from=build-apsrtc-be /src/prisma ./prisma
COPY --from=build-apsrtc-be /src/dist ./dist
RUN mkdir -p /app/apsrtc-smart-transit/backend/data

# Built React frontends
COPY --from=build-road-mitra-fe /src/dist /var/www/road-mitra
COPY --from=build-apsrtc-fe /src/dist /var/www/apsrtc

# Nginx reverse proxy & entrypoint
WORKDIR /app
COPY nginx.conf.template /etc/nginx/nginx.conf.template
COPY start.sh /app/start.sh
RUN sed -i 's/\r$//' /app/start.sh && chmod +x /app/start.sh

EXPOSE 8080
CMD ["/app/start.sh"]
