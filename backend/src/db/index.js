
const { Pool } = require('pg');
const logger = require('../utils/logger');

const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME     || 'saas_analytics',
  user:     process.env.DB_USER     || 'app_user',
  password: process.env.DB_PASSWORD || 'changeme',
  max:      parseInt(process.env.DB_POOL_MAX || '20'),
  idleTimeoutMillis:    30000,
  connectionTimeoutMillis: 2000,
  ssl: process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }   
    : false,
});

pool.on('error', (err) => {
  logger.error('Unexpected DB pool error', { error: err.message });
});


async function getClient(tenantId) {
  const client = await pool.connect();
  if (tenantId) {
    await client.query(
      `SELECT set_config('app.current_tenant', $1, true)`,
      [tenantId]
    );
  }
  return {
    client,
    done: () => client.release(),
  };
}


async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  logger.debug('db.query', { text: text.slice(0, 80), duration, rows: res.rowCount });
  return res;
}


async function tenantQuery(tenantId, text, params) {
  const { client, done } = await getClient(tenantId);
  try {
    const res = await client.query(text, params);
    return res;
  } finally {
    done();
  }
}

module.exports = { pool, getClient, query, tenantQuery };
