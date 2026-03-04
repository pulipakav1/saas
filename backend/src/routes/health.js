// src/routes/health.js
const express = require('express');
const db = require('../db');
const cache = require('../services/cache');

const router = express.Router();

router.get('/', async (req, res) => {
  const checks = { api: 'ok', db: 'unknown', cache: 'unknown' };

  try {
    await db.query('SELECT 1');
    checks.db = 'ok';
  } catch {
    checks.db = 'error';
  }

  try {
    await cache.set('health:ping', '1', { EX: 5 });
    checks.cache = 'ok';
  } catch {
    checks.cache = 'degraded'; // non-fatal
  }

  const status = checks.db === 'error' ? 503 : 200;
  res.status(status).json({
    status: status === 200 ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    checks,
    uptime: process.uptime(),
  });
});

module.exports = router;
