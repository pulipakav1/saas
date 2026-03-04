# ── Build Stage ───────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Install deps first (layer caching)
COPY package*.json ./
# Use npm install so a package-lock.json is not required in the repo
RUN npm install --only=production

# ── Production Image ──────────────────────────────────────────────────────────
FROM node:20-alpine AS production

# Security: run as non-root
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Install tini before dropping privileges (requires root)
RUN apk add --no-cache tini

# Copy from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --chown=appuser:appgroup . .

USER appuser

EXPOSE 3001

ENTRYPOINT ["/sbin/tini", "--"]

CMD ["node", "src/index.js"]

# Health check for ECS task health
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:3001/health || exit 1
