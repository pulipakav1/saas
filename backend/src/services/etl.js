

const cron = require('node-cron');
const db   = require('../db');
const logger = require('../utils/logger');

async function computeDAU(date = 'CURRENT_DATE - 1') {
  logger.info('ETL: computing DAU');
  await db.query(`
    INSERT INTO analytics_metrics (tenant_id, metric_date, metric_name, metric_value)
    SELECT
      tenant_id,
      ${date}::date,
      'dau',
      COUNT(DISTINCT user_id)
    FROM analytics_events
    WHERE occurred_at::date = ${date}::date
      AND user_id IS NOT NULL
    GROUP BY tenant_id
    ON CONFLICT (tenant_id, metric_date, metric_name, '', '')
    DO UPDATE SET metric_value = EXCLUDED.metric_value, created_at = NOW()
  `);
}

async function computeChurnRate() {
  logger.info('ETL: computing churn rate');
  await db.query(`
    INSERT INTO analytics_metrics (tenant_id, metric_date, metric_name, metric_value)
    WITH period_a AS (   -- 31–60 days ago (cohort)
      SELECT tenant_id, user_id
      FROM analytics_events
      WHERE occurred_at BETWEEN NOW() - INTERVAL '60 days' AND NOW() - INTERVAL '31 days'
        AND user_id IS NOT NULL
      GROUP BY tenant_id, user_id
    ),
    period_b AS (        -- last 30 days (retained)
      SELECT tenant_id, user_id
      FROM analytics_events
      WHERE occurred_at > NOW() - INTERVAL '30 days'
        AND user_id IS NOT NULL
      GROUP BY tenant_id, user_id
    ),
    churn AS (
      SELECT a.tenant_id,
             COUNT(DISTINCT a.user_id)                        AS cohort_size,
             COUNT(DISTINCT b.user_id)                        AS retained,
             COUNT(DISTINCT a.user_id) - COUNT(DISTINCT b.user_id) AS churned
      FROM period_a a
      LEFT JOIN period_b b USING (tenant_id, user_id)
      GROUP BY a.tenant_id
    )
    SELECT
      tenant_id,
      CURRENT_DATE,
      'churn_rate',
      CASE WHEN cohort_size > 0
           THEN ROUND((churned::numeric / cohort_size * 100), 2)
           ELSE 0 END
    FROM churn
    ON CONFLICT (tenant_id, metric_date, metric_name, '', '')
    DO UPDATE SET metric_value = EXCLUDED.metric_value, created_at = NOW()
  `);
}

async function computeSignups() {
  logger.info('ETL: computing signups');
  await db.query(`
    INSERT INTO analytics_metrics (tenant_id, metric_date, metric_name, metric_value)
    SELECT
      tenant_id,
      (CURRENT_DATE - 1),
      'signups',
      COUNT(*)
    FROM users
    WHERE created_at::date = CURRENT_DATE - 1
    GROUP BY tenant_id
    ON CONFLICT (tenant_id, metric_date, metric_name, '', '')
    DO UPDATE SET metric_value = EXCLUDED.metric_value, created_at = NOW()
  `);
}


async function runChurnPredictions() {
  logger.info('ETL: running churn predictions');

  const { rows: users } = await db.query(`
    SELECT
      u.id          AS user_id,
      u.tenant_id,
      EXTRACT(EPOCH FROM (NOW() - MAX(e.occurred_at))) / 86400 AS days_since_last_event,
      COUNT(e.id)   AS event_count_30d,
      COUNT(DISTINCT DATE(e.occurred_at)) AS active_days_30d
    FROM users u
    LEFT JOIN analytics_events e
      ON e.user_id = u.id
      AND e.occurred_at > NOW() - INTERVAL '30 days'
    GROUP BY u.id, u.tenant_id
  `);

  if (!users.length) return;

  const predictions = users.map(u => {
    const recency    = Math.min(u.days_since_last_event || 30, 30);
    const frequency  = Math.min(u.event_count_30d || 0, 100);
    const activeDays = Math.min(u.active_days_30d || 0, 30);

    const raw = (recency / 30) * 0.5 + (1 - frequency / 100) * 0.3 + (1 - activeDays / 30) * 0.2;
    const prob = Math.min(0.99, Math.max(0.01, raw + (Math.random() * 0.05 - 0.025)));

    const riskTier =
      prob >= 0.8 ? 'critical' :
      prob >= 0.6 ? 'high' :
      prob >= 0.3 ? 'medium' : 'low';

    return {
      user_id:   u.user_id,
      tenant_id: u.tenant_id,
      churn_prob: prob.toFixed(4),
      risk_tier: riskTier,
      features: {
        days_since_last_event: Math.round(recency),
        event_count_30d:       u.event_count_30d,
        active_days_30d:       u.active_days_30d,
      },
    };
  });

  for (const p of predictions) {
    await db.query(`
      INSERT INTO churn_predictions (tenant_id, user_id, churn_prob, risk_tier, features)
      VALUES ($1, $2, $3, $4, $5)
    `, [p.tenant_id, p.user_id, p.churn_prob, p.risk_tier, JSON.stringify(p.features)]);
  }

  logger.info(`ETL: inserted ${predictions.length} churn predictions`);
}

async function refreshViews() {
  logger.info('ETL: refreshing materialized views');
  await db.query(`SELECT refresh_tenant_summary()`);
}

async function runETL() {
  const start = Date.now();
  logger.info('ETL pipeline starting');
  try {
    await computeDAU();
    await computeChurnRate();
    await computeSignups();
    await runChurnPredictions();
    await refreshViews();
    logger.info(`ETL pipeline completed in ${Date.now() - start}ms`);
  } catch (err) {
    logger.error('ETL pipeline failed', { error: err.message, stack: err.stack });
  }
}

function startScheduler() {
  cron.schedule('5 * * * *', runETL, { timezone: 'UTC' });

  cron.schedule('*/15 * * * *', refreshViews, { timezone: 'UTC' });

  logger.info('ETL scheduler started');
}

module.exports = { startScheduler, runETL };
