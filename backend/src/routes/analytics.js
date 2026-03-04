// src/routes/analytics.js
// All routes are pre-scoped to req.tenantId via RLS + tenantMiddleware

const express = require('express');
const Joi     = require('joi');
const db      = require('../db');
const cache   = require('../services/cache');
const { AppError, validate } = require('../utils/errors');

const router = express.Router();

// ── Schema validators ────────────────────────────────────────────────────────
const metricsQuerySchema = Joi.object({
  from:    Joi.string().isoDate().default(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  }),
  to:      Joi.string().isoDate().default(() => new Date().toISOString().slice(0, 10)),
  metric:  Joi.string().valid('dau','mau','revenue','churn_rate','signups','avg_session_duration'),
  granularity: Joi.string().valid('day','week','month').default('day'),
});

// ── Cache helper ─────────────────────────────────────────────────────────────
async function withCache(key, ttlSeconds, fn) {
  try {
    const cached = await cache.get(key);
    if (cached) return JSON.parse(cached);
  } catch (_) {}
  const data = await fn();
  try { await cache.set(key, JSON.stringify(data), { EX: ttlSeconds }); } catch (_) {}
  return data;
}

// ── GET /api/analytics/summary ───────────────────────────────────────────────
// KPI snapshot for the dashboard header
router.get('/summary', async (req, res, next) => {
  try {
    const cacheKey = `summary:${req.tenantId}`;
    const data = await withCache(cacheKey, 60, async () => {
      const { rows } = await db.tenantQuery(req.tenantId, `
        WITH latest AS (
          SELECT metric_name, metric_value
          FROM analytics_metrics
          WHERE tenant_id = $1
            AND metric_date = CURRENT_DATE - 1
        ),
        prev AS (
          SELECT metric_name, metric_value
          FROM analytics_metrics
          WHERE tenant_id = $1
            AND metric_date = CURRENT_DATE - 8   -- 7 days ago
        )
        SELECT
          l.metric_name,
          l.metric_value               AS current_val,
          p.metric_value               AS prev_val,
          CASE WHEN p.metric_value > 0
               THEN ROUND(((l.metric_value - p.metric_value) / p.metric_value * 100)::numeric, 1)
               ELSE NULL END           AS pct_change
        FROM latest l
        LEFT JOIN prev p USING (metric_name)
        WHERE l.metric_name IN ('dau','revenue','churn_rate','signups')
      `, [req.tenantId]);
      return rows;
    });
    res.json({ data, tenant: req.tenant });
  } catch (err) { next(err); }
});

// ── GET /api/analytics/metrics ───────────────────────────────────────────────
// Time-series data for charts
router.get('/metrics', async (req, res, next) => {
  try {
    const { error, value: q } = metricsQuerySchema.validate(req.query);
    if (error) return next(new AppError(error.message, 400));

    const cacheKey = `metrics:${req.tenantId}:${q.metric || 'all'}:${q.from}:${q.to}:${q.granularity}`;
    const data = await withCache(cacheKey, 120, async () => {
      // Granularity truncation
      const trunc = {
        day:   "DATE_TRUNC('day', metric_date)",
        week:  "DATE_TRUNC('week', metric_date)",
        month: "DATE_TRUNC('month', metric_date)",
      }[q.granularity];

      const metricFilter = q.metric ? `AND metric_name = '${q.metric}'` : '';

      const { rows } = await db.tenantQuery(req.tenantId, `
        SELECT
          ${trunc}::date                AS period,
          metric_name,
          ROUND(AVG(metric_value)::numeric, 2) AS value
        FROM analytics_metrics
        WHERE tenant_id = $1
          AND metric_date BETWEEN $2::date AND $3::date
          ${metricFilter}
        GROUP BY 1, 2
        ORDER BY 1 ASC, 2
      `, [req.tenantId, q.from, q.to]);
      return rows;
    });

    res.json({ data, meta: { from: q.from, to: q.to, granularity: q.granularity } });
  } catch (err) { next(err); }
});

// ── GET /api/analytics/churn ─────────────────────────────────────────────────
// Churn risk breakdown + top at-risk users
router.get('/churn', async (req, res, next) => {
  try {
    const cacheKey = `churn:${req.tenantId}`;
    const data = await withCache(cacheKey, 300, async () => {
      const [riskBreakdown, topAtRisk, trend] = await Promise.all([
        // Risk tier distribution
        db.tenantQuery(req.tenantId, `
          SELECT risk_tier, COUNT(*) AS user_count,
                 ROUND(AVG(churn_prob)::numeric, 3) AS avg_prob
          FROM churn_predictions
          WHERE tenant_id = $1
            AND predicted_at > NOW() - INTERVAL '24 hours'
          GROUP BY risk_tier
          ORDER BY avg_prob DESC
        `, [req.tenantId]),

        // Top 10 high-risk users
        db.tenantQuery(req.tenantId, `
          SELECT cp.user_id, u.email, u.name,
                 cp.churn_prob, cp.risk_tier, cp.features,
                 u.last_login_at
          FROM churn_predictions cp
          JOIN users u ON u.id = cp.user_id
          WHERE cp.tenant_id = $1
            AND cp.risk_tier IN ('high','critical')
            AND cp.predicted_at > NOW() - INTERVAL '24 hours'
          ORDER BY cp.churn_prob DESC
          LIMIT 10
        `, [req.tenantId]),

        // 30-day churn rate trend
        db.tenantQuery(req.tenantId, `
          SELECT metric_date AS date,
                 metric_value AS churn_rate
          FROM analytics_metrics
          WHERE tenant_id = $1
            AND metric_name = 'churn_rate'
            AND metric_date >= CURRENT_DATE - 30
          ORDER BY metric_date
        `, [req.tenantId]),
      ]);

      return {
        riskBreakdown: riskBreakdown.rows,
        topAtRisk:     topAtRisk.rows,
        trend:         trend.rows,
      };
    });

    res.json({ data });
  } catch (err) { next(err); }
});

// ── GET /api/analytics/users ─────────────────────────────────────────────────
router.get('/users', async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page  || '1'));
    const limit = Math.min(100, parseInt(req.query.limit || '20'));
    const offset = (page - 1) * limit;

    const { rows } = await db.tenantQuery(req.tenantId, `
      SELECT u.id, u.email, u.name, u.role, u.last_login_at, u.created_at,
             cp.churn_prob, cp.risk_tier
      FROM users u
      LEFT JOIN LATERAL (
        SELECT churn_prob, risk_tier
        FROM churn_predictions
        WHERE user_id = u.id
        ORDER BY predicted_at DESC LIMIT 1
      ) cp ON true
      WHERE u.tenant_id = $1
      ORDER BY u.created_at DESC
      LIMIT $2 OFFSET $3
    `, [req.tenantId, limit, offset]);

    const { rows: countRows } = await db.tenantQuery(req.tenantId,
      `SELECT COUNT(*) FROM users WHERE tenant_id = $1`, [req.tenantId]
    );

    res.json({
      data: rows,
      meta: { page, limit, total: parseInt(countRows[0].count) },
    });
  } catch (err) { next(err); }
});

// ── POST /api/analytics/events ───────────────────────────────────────────────
// Ingest a single event (SDK endpoint)
router.post('/events', async (req, res, next) => {
  try {
    const schema = Joi.object({
      event_type:  Joi.string().max(100).required(),
      user_id:     Joi.string().uuid(),
      session_id:  Joi.string().max(255),
      properties:  Joi.object().default({}),
    });
    const { error, value } = schema.validate(req.body);
    if (error) return next(new AppError(error.message, 400));

    await db.tenantQuery(req.tenantId, `
      INSERT INTO analytics_events (tenant_id, user_id, event_type, properties, session_id, ip_address, user_agent)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [
      req.tenantId,
      value.user_id || null,
      value.event_type,
      JSON.stringify(value.properties),
      value.session_id || null,
      req.ip,
      req.headers['user-agent'] || null,
    ]);

    res.status(202).json({ accepted: true });
  } catch (err) { next(err); }
});

module.exports = router;
