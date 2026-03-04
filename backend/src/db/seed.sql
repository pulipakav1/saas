
CREATE OR REPLACE FUNCTION random_past_date(days INT)
RETURNS TIMESTAMPTZ LANGUAGE sql AS $$
  SELECT NOW() - (random() * days || ' days')::INTERVAL;
$$;

DO $$
DECLARE
  tenant_ids UUID[] := ARRAY[
    '11111111-1111-1111-1111-111111111111'::uuid,
    '22222222-2222-2222-2222-222222222222'::uuid,
    '33333333-3333-3333-3333-333333333333'::uuid
  ];
  user_counts INT[] := ARRAY[150, 75, 30];
  tid UUID;
  cnt INT;
  i INT;
  roles TEXT[] := ARRAY['owner','admin','analyst','viewer'];
BEGIN
  FOR idx IN 1..3 LOOP
    tid := tenant_ids[idx];
    cnt := user_counts[idx];
    FOR i IN 1..cnt LOOP
      INSERT INTO users (tenant_id, email, name, role, last_login_at, created_at)
      VALUES (
        tid,
        'user' || i || '@tenant' || idx || '.demo',
        'User ' || i,
        roles[1 + (i % 4)],
        CASE WHEN random() > 0.2 THEN random_past_date(30) ELSE NULL END,
        random_past_date(180)
      ) ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;
END;
$$;


DO $$
DECLARE
  tenant_ids UUID[] := ARRAY[
    '11111111-1111-1111-1111-111111111111'::uuid,
    '22222222-2222-2222-2222-222222222222'::uuid,
    '33333333-3333-3333-3333-333333333333'::uuid
  ];
  base_dau INT[] := ARRAY[120, 55, 18];
  base_rev NUMERIC[] := ARRAY[45000, 12000, 800];
  d DATE;
  tid UUID;
  i INT;
  growth NUMERIC;
BEGIN
  FOR day_offset IN 0..89 LOOP
    d := CURRENT_DATE - day_offset;
    growth := 1 + (day_offset * 0.002);  

    FOR i IN 1..3 LOOP
      tid := tenant_ids[i];

      INSERT INTO analytics_metrics (tenant_id, metric_date, metric_name, metric_value)
      VALUES (tid, d, 'dau', ROUND((base_dau[i] * growth * (0.85 + random() * 0.3))::numeric, 0))
      ON CONFLICT DO NOTHING;

      IF EXTRACT(DAY FROM d) = 1 THEN
        INSERT INTO analytics_metrics (tenant_id, metric_date, metric_name, metric_value)
        VALUES (tid, d, 'mau', ROUND((base_dau[i] * growth * 3.2 * (0.9 + random() * 0.2))::numeric, 0))
        ON CONFLICT DO NOTHING;
      END IF;

      
      INSERT INTO analytics_metrics (tenant_id, metric_date, metric_name, metric_value)
      VALUES (tid, d, 'revenue', ROUND((base_rev[i] / 30 * growth * (0.9 + random() * 0.2))::numeric, 2))
      ON CONFLICT DO NOTHING;

      INSERT INTO analytics_metrics (tenant_id, metric_date, metric_name, metric_value)
      VALUES (tid, d, 'churn_rate', ROUND((2.5 - (i * 0.3) + (random() * 1.5))::numeric, 2))
      ON CONFLICT DO NOTHING;

      INSERT INTO analytics_metrics (tenant_id, metric_date, metric_name, metric_value)
      VALUES (tid, d, 'signups', ROUND((base_dau[i] * 0.05 * (0.7 + random() * 0.6))::numeric, 0))
      ON CONFLICT DO NOTHING;

      INSERT INTO analytics_metrics (tenant_id, metric_date, metric_name, metric_value)
      VALUES (tid, d, 'avg_session_duration', ROUND((180 + random() * 420)::numeric, 0))
      ON CONFLICT DO NOTHING;

    END LOOP;
  END LOOP;
END;
$$;
