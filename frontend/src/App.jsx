// src/App.jsx
import { useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import axios from 'axios';

// ── API client ────────────────────────────────────────────────────────────────
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const DEMO_TENANTS = [
  { id: '11111111-1111-1111-1111-111111111111', displayId: 1, name: 'Rohit',   plan: 'enterprise', subdomain: 'rohit' },
  { id: '22222222-2222-2222-2222-222222222222', displayId: 2, name: 'Sai Ram', plan: 'growth',     subdomain: 'sairam' },
  { id: '33333333-3333-3333-3333-333333333333', displayId: 3, name: 'Vishu',   plan: 'starter',    subdomain: 'vishu' },
  { id: '44444444-4444-4444-4444-444444444444', displayId: 4, name: 'Vashu',   plan: 'starter',    subdomain: 'vashu' },
  { id: '55555555-5555-5555-5555-555555555555', displayId: 5, name: 'Swathi',  plan: 'starter',    subdomain: 'swathi' },
  { id: '66666666-6666-6666-6666-666666666666', displayId: 6, name: 'PK',      plan: 'starter',    subdomain: 'pk' },
];

const api = axios.create({ baseURL: API_BASE });

api.interceptors.request.use(config => {
  const tenantId = localStorage.getItem('tenantId');
  if (tenantId) config.headers['x-tenant-id'] = tenantId;
  return config;
});

// ── React Query client ────────────────────────────────────────────────────────
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: 2 },
  },
});

// ── Hooks ─────────────────────────────────────────────────────────────────────
function useSummary()  { return useQuery({ queryKey: ['summary'],  queryFn: () => api.get('/api/analytics/summary').then(r => r.data) }); }
function useMetrics(metric, from, to) {
  return useQuery({
    queryKey: ['metrics', metric, from, to],
    queryFn: () => api.get('/api/analytics/metrics', { params: { metric, from, to, granularity: 'day' } }).then(r => r.data),
  });
}
function useChurn() { return useQuery({ queryKey: ['churn'], queryFn: () => api.get('/api/analytics/churn').then(r => r.data) }); }
function useUsers(page = 1) {
  return useQuery({ queryKey: ['users', page], queryFn: () => api.get('/api/analytics/users', { params: { page, limit: 10 } }).then(r => r.data) });
}

// ── Helper: generate mock data when API is unavailable ───────────────────────
function generateMockMetrics(metric, days = 30) {
  const configs = {
    dau:         { base: 120, variance: 25, label: 'DAU' },
    revenue:     { base: 1500, variance: 300, label: 'Revenue' },
    churn_rate:  { base: 3.2, variance: 0.8, label: 'Churn %' },
    signups:     { base: 15, variance: 5, label: 'Signups' },
  };
  const cfg = configs[metric] || configs.dau;
  return Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (days - i));
    return {
      period: d.toISOString().slice(0, 10),
      metric_name: metric,
      value: +(cfg.base + (Math.random() - 0.5) * cfg.variance * 2).toFixed(2),
    };
  });
}

const MOCK_SUMMARY = [
  { metric_name: 'dau',        current_val: 127,  pct_change: 8.3 },
  { metric_name: 'revenue',    current_val: 1847, pct_change: 12.1 },
  { metric_name: 'churn_rate', current_val: 2.8,  pct_change: -0.4 },
  { metric_name: 'signups',    current_val: 23,   pct_change: 15.2 },
];

const MOCK_CHURN_RISK = [
  { risk_tier: 'critical', user_count: 8,  avg_prob: 0.91 },
  { risk_tier: 'high',     user_count: 22, avg_prob: 0.71 },
  { risk_tier: 'medium',   user_count: 47, avg_prob: 0.42 },
  { risk_tier: 'low',      user_count: 93, avg_prob: 0.12 },
];

// ── Color palette ─────────────────────────────────────────────────────────────
const COLORS = {
  primary:  '#6366f1',
  success:  '#22c55e',
  danger:   '#ef4444',
  warning:  '#f59e0b',
  info:     '#0ea5e9',
  muted:    '#64748b',
  surface:  '#020617',
  border:   '#1f2937',
  bg:       '#020617',
  text:     '#e5e7eb',
  subtext:  '#9ca3af',
  accent:   '#a855f7',
};

const RISK_COLORS = {
  critical: '#ef4444',
  high:     '#f97316',
  medium:   '#f59e0b',
  low:      '#22c55e',
};

// ── Components ────────────────────────────────────────────────────────────────

function Badge({ plan }) {
  const colors = {
    starter:    'bg-slate-700 text-slate-300',
    growth:     'bg-indigo-900 text-indigo-300',
    enterprise: 'bg-violet-900 text-violet-300',
  };
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${colors[plan] || colors.starter}`}>
      {plan?.toUpperCase()}
    </span>
  );
}

function KpiCard({ label, value, change, prefix = '', suffix = '', inverse = false }) {
  const positive = inverse ? change < 0 : change > 0;
  const color = change === null ? COLORS.muted : positive ? '#22c55e' : '#ef4444';
  const arrow = change > 0 ? '▲' : '▼';

  const cardStyle = {
    background: 'radial-gradient(circle at top left, rgba(99,102,241,0.22), rgba(15,23,42,0.96))',
    border: `1px solid ${COLORS.border}`,
    boxShadow: '0 18px 45px rgba(15,23,42,0.9)',
  };

  return (
    <div style={cardStyle}
      className="rounded-xl p-5 flex flex-col gap-2 transition-transform duration-150 hover:-translate-y-0.5">
      <div style={{ color: COLORS.subtext }} className="text-xs font-semibold uppercase tracking-widest">{label}</div>
      <div style={{ color: COLORS.text }} className="text-3xl font-bold tracking-tight">
        {prefix}{typeof value === 'number' ? value.toLocaleString() : value}{suffix}
      </div>
      {change !== null && (
        <div style={{ color }} className="text-sm font-medium flex items-center gap-1">
          {arrow} {Math.abs(change)}% vs last week
        </div>
      )}
    </div>
  );
}

function SectionHeader({ title, subtitle }) {
  return (
    <div className="mb-4">
      <h2 style={{ color: COLORS.text }} className="text-lg font-bold">{title}</h2>
      {subtitle && <p style={{ color: COLORS.subtext }} className="text-sm">{subtitle}</p>}
    </div>
  );
}

function ChartCard({ title, children, span = 1 }) {
  return (
    <div
      style={{
        background: 'linear-gradient(145deg, rgba(15,23,42,0.98), rgba(15,23,42,0.92))',
        border: `1px solid ${COLORS.border}`,
        gridColumn: `span ${span}`,
        boxShadow: '0 14px 35px rgba(15,23,42,0.8)',
      }}
      className="rounded-xl p-5"
    >
      <div style={{ color: COLORS.text }} className="text-sm font-semibold mb-4">{title}</div>
      {children}
    </div>
  );
}

function TenantSwitcher({ current, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <span style={{ color: COLORS.subtext }} className="text-xs">Tenant:</span>
      <select
        value={current.id}
        onChange={e => {
          const t = DEMO_TENANTS.find(t => t.id === e.target.value);
          onChange(t);
        }}
        style={{ background: COLORS.surface, border: `1px solid ${COLORS.border}`, color: COLORS.text }}
        className="text-sm rounded-lg px-3 py-1.5 outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {DEMO_TENANTS.map(t => (
          <option key={t.id} value={t.id}>{`${t.displayId}. ${t.name}`}</option>
        ))}
      </select>
      <Badge plan={current.plan} />
    </div>
  );
}

// ── Overview Tab ─────────────────────────────────────────────────────────────
function OverviewTab() {
  const { data: summaryData } = useSummary();
  const from = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const to   = new Date().toISOString().slice(0, 10);
  const { data: dauData }     = useMetrics('dau',     from, to);
  const { data: revenueData } = useMetrics('revenue', from, to);

  const summary = summaryData?.data || MOCK_SUMMARY;
  const dau     = (dauData?.data || generateMockMetrics('dau')).map(d => ({ ...d, date: d.period }));
  const revenue = (revenueData?.data || generateMockMetrics('revenue')).map(d => ({ ...d, date: d.period }));

  const get = (name) => summary.find(s => s.metric_name === name) || {};

  return (
    <div className="flex flex-col gap-6">
      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <KpiCard label="Daily Active Users"  value={get('dau').current_val || 127}  change={get('dau').pct_change ?? 8.3} />
        <KpiCard label="Daily Revenue ($)"   value={get('revenue').current_val || 1847} change={get('revenue').pct_change ?? 12.1} prefix="$" />
        <KpiCard label="Churn Rate (%)"      value={get('churn_rate').current_val ?? 2.8} change={get('churn_rate').pct_change ?? -0.4} suffix="%" inverse />
        <KpiCard label="New Signups"         value={get('signups').current_val || 23} change={get('signups').pct_change ?? 15.2} />
      </div>

      {/* Charts Row */}
      <div className="grid gap-4" style={{ gridTemplateColumns: '2fr 1fr' }}>
        <ChartCard title="Daily Active Users — 30 Days">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={dau} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="dauGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLORS.primary} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={COLORS.primary} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
              <XAxis dataKey="date" tick={{ fill: COLORS.subtext, fontSize: 11 }} tickFormatter={d => d.slice(5)} />
              <YAxis tick={{ fill: COLORS.subtext, fontSize: 11 }} />
              <Tooltip contentStyle={{ background: COLORS.bg, border: `1px solid ${COLORS.border}`, color: COLORS.text }} />
              <Area type="monotone" dataKey="value" stroke={COLORS.primary} strokeWidth={2} fill="url(#dauGrad)" name="DAU" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Revenue — 30 Days">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={revenue.slice(-14)} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
              <XAxis dataKey="date" tick={{ fill: COLORS.subtext, fontSize: 11 }} tickFormatter={d => d.slice(5)} />
              <YAxis tick={{ fill: COLORS.subtext, fontSize: 11 }} />
              <Tooltip contentStyle={{ background: COLORS.bg, border: `1px solid ${COLORS.border}`, color: COLORS.text }}
                formatter={v => [`$${v.toLocaleString()}`, 'Revenue']} />
              <Bar dataKey="value" fill={COLORS.success} radius={[3, 3, 0, 0]} name="Revenue ($)" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}

// ── Churn Tab ─────────────────────────────────────────────────────────────────
function ChurnTab() {
  const { data } = useChurn();
  const churnData = data?.data;
  const riskBreakdown = churnData?.riskBreakdown || MOCK_CHURN_RISK;
  const trendRaw = churnData?.trend || generateMockMetrics('churn_rate');
  const trend = trendRaw.map(d => ({ ...d, date: d.period || d.date }));
  const topAtRisk = churnData?.topAtRisk || Array.from({ length: 6 }, (_, i) => ({
    email: `user${i + 1}@demo.com`, name: `User ${i + 1}`,
    churn_prob: 0.95 - i * 0.07,
    risk_tier: i < 2 ? 'critical' : i < 4 ? 'high' : 'medium',
    last_login_at: new Date(Date.now() - (i + 1) * 5 * 86400_000).toISOString(),
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4" style={{ gridTemplateColumns: '1fr 1fr' }}>
        {/* Pie chart */}
        <ChartCard title="Churn Risk Distribution">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={riskBreakdown} dataKey="user_count" nameKey="risk_tier" cx="50%" cy="50%" outerRadius={90} label={({ risk_tier, user_count }) => `${risk_tier}: ${user_count}`}>
                {riskBreakdown.map((entry) => (
                  <Cell key={entry.risk_tier} fill={RISK_COLORS[entry.risk_tier]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: COLORS.bg, border: `1px solid ${COLORS.border}`, color: COLORS.text }}
                formatter={(v, n, p) => [v + ' users', p.payload.risk_tier]} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Churn rate trend */}
        <ChartCard title="Churn Rate Trend — 30 Days">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={trend} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
              <XAxis dataKey="date" tick={{ fill: COLORS.subtext, fontSize: 11 }} tickFormatter={d => d.slice(5)} />
              <YAxis tick={{ fill: COLORS.subtext, fontSize: 11 }} />
              <Tooltip contentStyle={{ background: COLORS.bg, border: `1px solid ${COLORS.border}`, color: COLORS.text }}
                formatter={v => [`${v}%`, 'Churn Rate']} />
              <Line type="monotone" dataKey="value" stroke={COLORS.danger} strokeWidth={2} dot={false} name="Churn %" />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* At-risk users table */}
      <ChartCard title="⚠️ High-Risk Users — Intervention Recommended">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ color: COLORS.text, width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr style={{ color: COLORS.subtext, borderBottom: `1px solid ${COLORS.border}` }}>
                <th className="text-left py-2 pr-4">User</th>
                <th className="text-left py-2 pr-4">Risk Tier</th>
                <th className="text-left py-2 pr-4">Churn Prob</th>
                <th className="text-left py-2 pr-4">Last Active</th>
              </tr>
            </thead>
            <tbody>
              {topAtRisk.slice(0, 8).map((u, i) => (
                <tr key={i} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                  <td className="py-2 pr-4">{u.name || u.email}</td>
                  <td className="py-2 pr-4">
                    <span style={{ color: RISK_COLORS[u.risk_tier], fontWeight: 600 }}>{u.risk_tier}</span>
                  </td>
                  <td className="py-2 pr-4">
                    <div className="flex items-center gap-2">
                      <div style={{ background: COLORS.border, borderRadius: 4, height: 6, width: 80 }}>
                        <div style={{ background: RISK_COLORS[u.risk_tier], width: `${u.churn_prob * 100}%`, height: '100%', borderRadius: 4 }} />
                      </div>
                      {(u.churn_prob * 100).toFixed(0)}%
                    </div>
                  </td>
                  <td className="py-2 pr-4" style={{ color: COLORS.subtext }}>
                    {u.last_login_at ? new Date(u.last_login_at).toLocaleDateString() : 'Never'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
}

// ── Users Tab ─────────────────────────────────────────────────────────────────
function UsersTab() {
  const [page, setPage] = useState(1);
  const { data } = useUsers(page);
  const users = data?.data || Array.from({ length: 10 }, (_, i) => ({
    id: i, email: `user${i + 1}@demo.com`, name: `Demo User ${i + 1}`,
    role: ['owner', 'admin', 'analyst', 'viewer'][i % 4],
    last_login_at: new Date(Date.now() - i * 86400_000 * 2).toISOString(),
    churn_prob: Math.random(),
    risk_tier: ['low','medium','high','critical'][Math.floor(Math.random() * 4)],
  }));
  const total = data?.meta?.total || 150;

  return (
    <ChartCard title={`Users (${total.toLocaleString()} total)`}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ color: COLORS.text, width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
          <thead>
            <tr style={{ color: COLORS.subtext, borderBottom: `1px solid ${COLORS.border}` }}>
              {['Name', 'Email', 'Role', 'Last Login', 'Churn Risk'].map(h => (
                <th key={h} className="text-left py-2 pr-6">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.map((u, i) => (
              <tr key={u.id || i} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                <td className="py-2 pr-6 font-medium">{u.name}</td>
                <td className="py-2 pr-6" style={{ color: COLORS.subtext }}>{u.email}</td>
                <td className="py-2 pr-6">
                  <span style={{ background: COLORS.bg, border: `1px solid ${COLORS.border}`, borderRadius: 6, padding: '2px 8px', fontSize: 12 }}>
                    {u.role}
                  </span>
                </td>
                <td className="py-2 pr-6" style={{ color: COLORS.subtext }}>
                  {u.last_login_at ? new Date(u.last_login_at).toLocaleDateString() : '—'}
                </td>
                <td className="py-2 pr-6">
                  {u.risk_tier && (
                    <span style={{ color: RISK_COLORS[u.risk_tier], fontWeight: 600 }}>
                      {u.risk_tier} ({u.churn_prob ? (u.churn_prob * 100).toFixed(0) + '%' : '—'})
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Pagination */}
      <div className="flex items-center gap-3 mt-4 justify-end">
        <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
          style={{ background: COLORS.border, color: COLORS.text, border: 'none', borderRadius: 6, padding: '4px 12px', cursor: 'pointer', opacity: page === 1 ? 0.4 : 1 }}>
          ←
        </button>
        <span style={{ color: COLORS.subtext, fontSize: 13 }}>Page {page} of {Math.ceil(total / 10)}</span>
        <button onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(total / 10)}
          style={{ background: COLORS.border, color: COLORS.text, border: 'none', borderRadius: 6, padding: '4px 12px', cursor: 'pointer', opacity: page >= Math.ceil(total / 10) ? 0.4 : 1 }}>
          →
        </button>
      </div>
    </ChartCard>
  );
}

// ── Architecture Tab ──────────────────────────────────────────────────────────
function ArchitectureTab() {
  const nodes = [
    { x: 50,  y: 30,  label: 'React Dashboard', sub: 'Vite + React Query + Recharts', color: COLORS.info },
    { x: 50,  y: 160, label: 'Node.js / Express', sub: 'Tenant Middleware + REST API', color: COLORS.primary },
    { x: 20,  y: 290, label: 'PostgreSQL (RDS)', sub: 'RLS • Shared DB • Partitioning', color: COLORS.success },
    { x: 80,  y: 290, label: 'Redis (ElastiCache)', sub: 'Query Cache • Session Store', color: COLORS.warning },
    { x: 50,  y: 420, label: 'ETL Cron Jobs', sub: 'DAU • Revenue • Churn Pipeline', color: '#a855f7' },
    { x: 50,  y: 530, label: 'AWS ECS Fargate', sub: 'Auto-scaling • Multi-AZ • ALB', color: COLORS.danger },
  ];
  const edges = [[0,1],[1,2],[1,3],[2,4],[4,2],[1,5]];

  return (
    <ChartCard title="System Architecture">
      <div style={{ position: 'relative', height: 620, overflow: 'hidden' }}>
        <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
          {edges.map(([a, b], i) => {
            const ax = nodes[a].x + '%', ay = nodes[a].y + 40;
            const bx = nodes[b].x + '%', by = nodes[b].y;
            return <line key={i} x1={ax} y1={ay} x2={bx} y2={by}
              stroke={COLORS.border} strokeWidth={1.5} strokeDasharray="4 4" />;
          })}
        </svg>
        {nodes.map((n, i) => (
          <div key={i} style={{
            position: 'absolute',
            left: `calc(${n.x}% - 100px)`,
            top: n.y,
            width: 200,
            background: COLORS.bg,
            border: `1.5px solid ${n.color}`,
            borderRadius: 10,
            padding: '10px 14px',
            boxShadow: `0 0 16px ${n.color}33`,
          }}>
            <div style={{ color: n.color, fontWeight: 700, fontSize: 13 }}>{n.label}</div>
            <div style={{ color: COLORS.subtext, fontSize: 11, marginTop: 2 }}>{n.sub}</div>
          </div>
        ))}
      </div>
    </ChartCard>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
const TABS = ['Overview', 'Churn Analysis', 'Users', 'Architecture'];

function Dashboard() {
  const [tenant, setTenant] = useState(DEMO_TENANTS[0]);
  const [activeTab, setActiveTab] = useState('Overview');

  useEffect(() => {
    localStorage.setItem('tenantId', tenant.id);
    queryClient.invalidateQueries();
  }, [tenant]);

  return (
    <div style={{ background: COLORS.bg, minHeight: '100vh', fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Header */}
      <header style={{
        background: 'linear-gradient(120deg, rgba(15,23,42,0.95), rgba(30,64,175,0.96))',
        borderBottom: `1px solid ${COLORS.border}`,
        padding: '0 24px',
        height: 64,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 10,
        backdropFilter: 'blur(16px)',
      }}>
        <div className="flex items-center gap-3">
          <div style={{
            background: 'conic-gradient(from 180deg at 50% 50%, #6366f1, #a855f7, #22c55e, #6366f1)',
            width: 32,
            height: 32,
            borderRadius: 9999,
            padding: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <div style={{
              background: 'rgba(15,23,42,0.9)',
              borderRadius: 9999,
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 14,
              fontWeight: 800,
              color: '#f9fafb',
            }}>
              A
            </div>
          </div>
          <div className="flex flex-col">
            <span style={{ color: COLORS.text, fontWeight: 700, fontSize: 16, letterSpacing: '-0.3px' }}>AnalyticOS</span>
            <span style={{ color: COLORS.subtext, fontSize: 11 }}>Multi-Tenant SaaS analytics cockpit</span>
          </div>
        </div>
        <TenantSwitcher current={tenant} onChange={t => { setTenant(t); }} />
      </header>

      {/* Tab bar */}
      <nav style={{ background: COLORS.surface, borderBottom: `1px solid ${COLORS.border}`, padding: '8px 24px', display: 'flex', gap: 8 }}>
        {TABS.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              background: activeTab === tab ? 'rgba(79,70,229,0.16)' : 'transparent',
              border: `1px solid ${activeTab === tab ? COLORS.primary : 'transparent'}`,
              cursor: 'pointer',
              color: activeTab === tab ? COLORS.primary : COLORS.subtext,
              padding: '8px 14px',
              fontWeight: activeTab === tab ? 600 : 400,
              fontSize: 14,
              borderRadius: 9999,
              transition: 'all 0.15s ease-out',
            }}
          >
            {tab}
          </button>
        ))}
      </nav>

      {/* Content */}
      <main style={{ padding: 24, maxWidth: 1280, margin: '0 auto' }}>
        {/* Tenant banner */}
        <div style={{ background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: '10px 16px', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ color: COLORS.subtext, fontSize: 13 }}>Viewing:</span>
          <span style={{ color: COLORS.text, fontWeight: 600 }}>{tenant.name}</span>
          <Badge plan={tenant.plan} />
          <span style={{ color: COLORS.subtext, fontSize: 12, marginLeft: 'auto' }}>
            Tenant ID: <code style={{ color: COLORS.primary }}>{tenant.displayId}</code>
            {' '}— internal UUID hidden
          </span>
        </div>

        {activeTab === 'Overview'         && <OverviewTab />}
        {activeTab === 'Churn Analysis'   && <ChurnTab />}
        {activeTab === 'Users'            && <UsersTab />}
        {activeTab === 'Architecture'     && <ArchitectureTab />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Dashboard />
    </QueryClientProvider>
  );
}
