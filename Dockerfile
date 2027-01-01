# Multi-Hazard Disaster Early Warning System - Docker Container
# Stage 1: Install build dependencies (esbuild) and bundle/embed UI assets
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS builder

WORKDIR /app

# Install root build dependencies reproducibly from package-lock.json
COPY package.json package-lock.json ./
COPY server/package.json ./server/
RUN npm ci --workspaces=false

# Copy source files needed to build and sync embedded UI assets
COPY server/ ./server/
COPY web/ ./web/
COPY shared/design-tokens.json ./shared/
COPY scripts/ ./scripts/

# Synchronize static web assets into server embedded UI
RUN node scripts/sync-ui.mjs

# Stage 2: Minimal production runtime (Zero external runtime dependencies, native node:sqlite and Web Crypto)
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33

LABEL maintainer="Region Alerts Team"
LABEL description="Headless on-premise runner for Region Alerts Mission Control"

WORKDIR /app

# Copy only built runtime files (excluding devDependencies such as esbuild)
COPY --from=builder /app/package.json ./
COPY --from=builder /app/server/package.json ./server/
COPY --from=builder /app/server/src ./server/src
COPY --from=builder /app/web/public ./web/public
COPY --from=builder /app/scripts/backup-sqlite.mjs ./scripts/backup-sqlite.mjs

# Prepare persistent data directory
RUN mkdir -p /app/data && chown -R node:node /app

USER node

# Default environment configuration
ENV NODE_ENV=production \
    ALLOW_TEST_TOKENS=false \
    PORT=8787 \
    HOST=0.0.0.0 \
    DATA_DIR=/app/data \
    SQLITE_PATH=/app/data/region_alerts.db \
    CRON_INTERVAL_MS=300000

VOLUME ["/app/data"]

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O - "http://127.0.0.1:${PORT:-8787}/api/health" || exit 1

CMD ["node", "server/src/standalone.js"]
