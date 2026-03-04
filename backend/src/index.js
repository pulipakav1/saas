// src/index.js
require('dotenv').config();
const express      = require('express');
const helmet       = require('helmet');
const cors         = require('cors');
const compression  = require('compression');
const rateLimit    = require('express-rate-limit');
const pinoHttp     = require('pino-http');

const logger            = require('./utils/logger');
const cache             = require('./services/cache');
const { startScheduler }= require('./services/etl');
const { tenantMiddleware } = require('./middleware/tenant');
const analyticsRouter   = require('./routes/analytics');
const tenantsRouter     = require('./routes/tenants');
const healthRouter      = require('./routes/health');
const { errorHandler }  = require('./utils/errors');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── Security & parsing middleware ─────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true,
}));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Structured HTTP logging ───────────────────────────────────────────────────
app.use(pinoHttp({ logger }));

// ── Rate limiting ─────────────────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 60 * 1000,   // 1 minute
  max: 300,              // 300 req/min per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, slow down.' },
});
app.use('/api/', limiter);

// ── Health check (no tenant needed) ──────────────────────────────────────────
app.use('/health', healthRouter);

// ── Tenant resolution ─────────────────────────────────────────────────────────
// All /api routes require a resolved tenant
app.use('/api', tenantMiddleware);

// ── API routes ────────────────────────────────────────────────────────────────
app.use('/api/analytics', analyticsRouter);
app.use('/api/tenants',   tenantsRouter);

// ── 404 handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use(errorHandler);

// ── Boot ──────────────────────────────────────────────────────────────────────
async function start() {
  await cache.connect();

  if (process.env.ENABLE_ETL !== 'false') {
    startScheduler();
  }

  app.listen(PORT, () => {
    logger.info(`API server running on port ${PORT}`, {
      env: process.env.NODE_ENV || 'development',
    });
  });
}

start().catch((err) => {
  logger.error('Failed to start server', { error: err.message });
  process.exit(1);
});

module.exports = app; // for testing
