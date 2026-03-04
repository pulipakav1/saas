// src/services/cache.js
// Redis client wrapper – gracefully degrades if Redis is unavailable
const { createClient } = require('redis');
const logger = require('../utils/logger');

let client = null;
let connected = false;

async function connect() {
  const url = process.env.REDIS_URL || 'redis://localhost:6379';
  client = createClient({ url });

  client.on('error', (err) => {
    connected = false;
    logger.warn('Redis error', { error: err.message });
  });

  client.on('ready', () => {
    connected = true;
    logger.info('Redis connected');
  });

  try {
    await client.connect();
  } catch (err) {
    logger.warn('Redis unavailable, running without cache', { error: err.message });
    connected = false;
  }
}

async function get(key) {
  if (!connected) return null;
  return client.get(key);
}

async function set(key, value, options = {}) {
  if (!connected) return;
  return client.set(key, value, options);
}

async function del(key) {
  if (!connected) return;
  return client.del(key);
}

async function flushTenant(tenantId) {
  if (!connected) return;
  // Delete all keys for a tenant (pattern delete)
  const keys = await client.keys(`*:${tenantId}*`);
  if (keys.length) await client.del(keys);
}

module.exports = { connect, get, set, del, flushTenant };
