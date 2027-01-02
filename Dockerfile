# syntax=docker/dockerfile:1.7

# ==============================================================================
# Stage 1: Install dependencies
# ==============================================================================
FROM node:22-bookworm-slim AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ==============================================================================
# Stage 2: Build Next.js standalone production bundle
# ==============================================================================
FROM node:22-bookworm-slim AS builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Public build-time variables (override via --build-arg or compose build.args)
ARG NEXT_PUBLIC_SITE_URL=https://pochta-nalchik.ru
ARG NEXT_PUBLIC_BASE_PATH=""
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}
ENV NEXT_PUBLIC_BASE_PATH=${NEXT_PUBLIC_BASE_PATH}

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json next.config.ts tsconfig.json eslint.config.mjs ./
COPY public ./public
COPY src ./src

# Never bake local runtime SQLite DB, legacy JSON DB, or customer uploads into the image
RUN rm -rf src/data/*.sqlite src/data/*.sqlite-wal src/data/*.sqlite-shm src/data/store-db.json src/data/storage

RUN npm run build

# ==============================================================================
# Stage 3: Minimal non-root production runtime
# ==============================================================================
FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV STORE_SQLITE_PATH=/app/src/data/pochta.sqlite
ENV STORE_STORAGE_DIR=/app/src/data/storage

# sqlite3 enables safe online backups via scripts/backup-sqlite.sh and integrity checks
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates sqlite3 \
  && rm -rf /var/lib/apt/lists/*

RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Ensure persistent SQLite + uploads/media mount points exist and are writable by nextjs
RUN mkdir -p /app/src/data/storage/uploads /app/src/data/storage/media \
  && chown -R nextjs:nodejs /app/src/data

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["node", "server.js"]
