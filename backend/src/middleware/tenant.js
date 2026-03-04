
const db = require('../db');
const cache = require('../services/cache');
const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');

const localCache = new Map();
const LOCAL_CACHE_TTL = 60_000; // 1 minute


function extractSubdomain(host = '') {
  const parts = host.split('.');
 
  if (parts.length >= 3 && !['www', 'api'].includes(parts[0])) {
    return parts[0].toLowerCase();
  }
  return null;
}


async function resolveTenant(identifier, byId = false) {
  const cacheKey = `tenant:${byId ? 'id' : 'sub'}:${identifier}`;

  
  try {
    const cached = await cache.get(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch (_) { /* Redis down, continue */ }

  
  const local = localCache.get(cacheKey);
  if (local && Date.now() - local.ts < LOCAL_CACHE_TTL) return local.data;

  
  const col  = byId ? 'id' : 'subdomain';
  const { rows } = await db.query(
    `SELECT id, name, subdomain, plan, status, settings
     FROM tenants WHERE ${col} = $1 AND status = 'active' LIMIT 1`,
    [identifier]
  );

  if (!rows[0]) return null;
  const tenant = rows[0];

  // Backfill caches
  try { await cache.set(cacheKey, JSON.stringify(tenant), { EX: 300 }); } catch (_) {}
  localCache.set(cacheKey, { data: tenant, ts: Date.now() });

  return tenant;
}


async function tenantMiddleware(req, res, next) {
  try {
    let tenant = null;

    const headerTenantId = req.headers['x-tenant-id'];
    if (headerTenantId) {
      tenant = await resolveTenant(headerTenantId, true);
    }

    if (!tenant) {
      const subdomain = extractSubdomain(req.hostname);
      if (subdomain) {
        tenant = await resolveTenant(subdomain);
      }
    }

    if (!tenant && req.auth?.['app.tenant_id']) {
      tenant = await resolveTenant(req.auth['app.tenant_id'], true);
    }

    if (!tenant) {
      return next(new AppError('Tenant not found or inactive', 404, 'TENANT_NOT_FOUND'));
    }

    req.tenantId = tenant.id;
    req.tenant   = tenant;

    logger.debug('tenant resolved', { tenantId: tenant.id, subdomain: tenant.subdomain });
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { tenantMiddleware, resolveTenant };
