
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";


CREATE TABLE tenants (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          VARCHAR(255) NOT NULL,
  subdomain     VARCHAR(100) UNIQUE NOT NULL,
  plan          VARCHAR(50) DEFAULT 'starter' CHECK (plan IN ('starter','growth','enterprise')),
  status        VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active','suspended','churned')),
  settings      JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);


CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email         VARCHAR(255) NOT NULL,
  name          VARCHAR(255),
  role          VARCHAR(50) DEFAULT 'viewer' CHECK (role IN ('owner','admin','analyst','viewer')),
  last_login_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(tenant_id, email)
);


CREATE TABLE analytics_events (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id       UUID REFERENCES users(id),
  event_type    VARCHAR(100) NOT NULL,  
  properties    JSONB DEFAULT '{}',
  session_id    VARCHAR(255),
  ip_address    INET,
  user_agent    TEXT,
  occurred_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_events_tenant_time  ON analytics_events(tenant_id, occurred_at DESC);
CREATE INDEX idx_events_type         ON analytics_events(tenant_id, event_type);
CREATE INDEX idx_events_user         ON analytics_events(user_id, occurred_at DESC);


CREATE TABLE analytics_metrics (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  metric_date   DATE NOT NULL,
  metric_name   VARCHAR(100) NOT NULL,  
  metric_value  NUMERIC(18,4) NOT NULL,
  dimension     VARCHAR(100),          
  dimension_val VARCHAR(255),
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX analytics_metrics_unique_row
  ON analytics_metrics(
    tenant_id,
    metric_date,
    metric_name,
    COALESCE(dimension, ''),
    COALESCE(dimension_val, '')
  );

CREATE INDEX idx_metrics_tenant_date ON analytics_metrics(tenant_id, metric_date DESC);
CREATE INDEX idx_metrics_name        ON analytics_metrics(tenant_id, metric_name, metric_date DESC);


CREATE TABLE churn_predictions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id),
  churn_prob      NUMERIC(5,4) CHECK (churn_prob BETWEEN 0 AND 1),
  risk_tier       VARCHAR(20) CHECK (risk_tier IN ('low','medium','high','critical')),
  features        JSONB DEFAULT '{}',  
  predicted_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_churn_tenant        ON churn_predictions(tenant_id, predicted_at DESC);
CREATE INDEX idx_churn_risk          ON churn_predictions(tenant_id, risk_tier, churn_prob DESC);


ALTER TABLE users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_events   ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_metrics  ENABLE ROW LEVEL SECURITY;
ALTER TABLE churn_predictions  ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;

CREATE POLICY tenant_isolation_users ON users
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid);

CREATE POLICY tenant_isolation_events ON analytics_events
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid);

CREATE POLICY tenant_isolation_metrics ON analytics_metrics
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid);

CREATE POLICY tenant_isolation_churn ON churn_predictions
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid);



CREATE MATERIALIZED VIEW mv_tenant_summary AS
SELECT
  t.id                                                          AS tenant_id,
  t.name                                                        AS tenant_name,
  t.plan,
  COUNT(DISTINCT u.id)                                          AS total_users,
  COUNT(DISTINCT CASE WHEN u.last_login_at > NOW() - INTERVAL '7 days' THEN u.id END) AS wau,
  COUNT(DISTINCT CASE WHEN u.last_login_at > NOW() - INTERVAL '30 days' THEN u.id END) AS mau,
  MAX(u.last_login_at)                                          AS last_activity
FROM tenants t
LEFT JOIN users u ON u.tenant_id = t.id
WHERE t.status = 'active'
GROUP BY t.id, t.name, t.plan;

CREATE UNIQUE INDEX ON mv_tenant_summary(tenant_id);

CREATE OR REPLACE FUNCTION refresh_tenant_summary()
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_tenant_summary;
END;
$$;


INSERT INTO tenants (id, name, subdomain, plan) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Rohit',   'rohit',   'enterprise'),
  ('22222222-2222-2222-2222-222222222222', 'Sai Ram', 'sairam',  'growth'),
  ('33333333-3333-3333-3333-333333333333', 'Vishu',   'vishu',   'starter'),
  ('44444444-4444-4444-4444-444444444444', 'Vashu',   'vashu',   'starter'),
  ('55555555-5555-5555-5555-555555555555', 'Swathi',  'swathi',  'starter'),
  ('66666666-6666-6666-6666-666666666666', 'PK',      'pk',      'starter');
