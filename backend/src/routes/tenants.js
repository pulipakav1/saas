const express = require('express');
const db = require('../db');
const router = express.Router();

router.get('/me', (req, res) => {
  res.json({ data: req.tenant });
});

router.get('/me/usage', async (req, res, next) => {
  try {
    const { rows } = await db.tenantQuery(req.tenantId, `
      SELECT
        COUNT(DISTINCT u.id)           AS total_users,
        COUNT(DISTINCT e.id)           AS events_30d
      FROM tenants t
      LEFT JOIN users u         ON u.tenant_id = t.id
      LEFT JOIN analytics_events e
        ON e.tenant_id = t.id
        AND e.occurred_at > NOW() - INTERVAL '30 days'
      WHERE t.id = $1
      GROUP BY t.id
    `, [req.tenantId]);

    const limits = {
      starter:    { users: 50,   events: 100_000 },
      growth:     { users: 500,  events: 1_000_000 },
      enterprise: { users: null, events: null },
    };

    res.json({
      data: {
        usage: rows[0] || { total_users: 0, events_30d: 0 },
        limits: limits[req.tenant.plan] || limits.starter,
        plan:   req.tenant.plan,
      },
    });
  } catch (err) { next(err); }
});

module.exports = router;
