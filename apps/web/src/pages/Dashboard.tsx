import { useMemo, useState } from 'react';
import { Button, Card, Input } from '@ds/components';
import { useDesignSystem } from '@ds/engine';

type Trend = 'up' | 'down' | 'flat';
type Status = 'success' | 'warning' | 'danger' | 'info';

const kpis: { label: string; value: string; delta: string; trend: Trend; note: string }[] = [
  { label: 'Monthly recurring revenue', value: '$48,290', delta: '+12.4%', trend: 'up', note: 'vs. last month' },
  { label: 'Active users', value: '3,184', delta: '+5.1%', trend: 'up', note: 'last 30 days' },
  { label: 'Churn rate', value: '2.3%', delta: '+0.4 pts', trend: 'down', note: 'vs. last month' },
  { label: 'Open tickets', value: '27', delta: '0', trend: 'flat', note: 'unchanged this week' },
];

const activity: { who: string; what: string; when: string; status: Status }[] = [
  { who: 'Priya Natarajan', what: 'upgraded the Northwind workspace to the Business plan', when: '4 min ago', status: 'success' },
  { who: 'Billing', what: 'invoice INV-2041 payment failed and will be retried', when: '32 min ago', status: 'danger' },
  { who: 'Marcus Lee', what: 'invited 6 teammates to Analytics', when: '1 h ago', status: 'info' },
  { who: 'Security', what: 'API key "ci-deploy" expires in 5 days', when: '3 h ago', status: 'warning' },
  { who: 'Sofia Alvarez', what: 'exported the Q3 revenue report', when: 'Yesterday', status: 'info' },
  { who: 'Jonas Becker', what: 'connected the data warehouse integration', when: 'Yesterday', status: 'success' },
];

const statusLabel: Record<Status, string> = {
  success: 'Completed',
  warning: 'Attention',
  danger: 'Failed',
  info: 'Update',
};

function initials(name: string): string {
  return name
    .split(' ')
    .map((p) => p.charAt(0))
    .join('')
    .slice(0, 2);
}

export function DashboardPage() {
  const { tenant, tenants } = useDesignSystem();
  const tenantName = tenants.find((t) => t.id === tenant)?.name ?? tenant;
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activity;
    return activity.filter((a) => `${a.who} ${a.what}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className="page" data-testid="page-dashboard">
      <div className="page__header">
        <div>
          <h1 className="page__title">Dashboard</h1>
          <p className="page__subtitle">Welcome back. Here is how {tenantName} is doing this month.</p>
        </div>
        <div className="page__header-actions">
          <Button variant="secondary">Export</Button>
          <Button variant="primary" data-testid="primary-action" icon={<span>+</span>}>
            New report
          </Button>
        </div>
      </div>

      <section className="kpi-grid" aria-label="Key metrics">
        {kpis.map((k) => (
          <Card key={k.label} className="kpi">
            <div className="kpi__label">{k.label}</div>
            <div className="kpi__value">{k.value}</div>
            <div className="kpi__meta">
              <span
                className={`badge badge--${k.trend === 'up' ? 'success' : k.trend === 'down' ? 'danger' : 'neutral'}`}
              >
                {k.delta}
              </span>
              <span className="kpi__note">{k.note}</span>
            </div>
          </Card>
        ))}
      </section>

      <div className="dashboard-grid">
        <Card
          title="Recent activity"
          subtitle="Events across your workspaces"
          actions={
            <Button variant="subtle" size="small">
              View all
            </Button>
          }
          padding="none"
        >
          <div className="activity-search">
            <Input
              label="Search activity"
              placeholder="Filter by person or event"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <ul className="activity-list">
            {filtered.map((a) => (
              <li key={a.who + a.what} className="activity-list__item">
                <span className="avatar" aria-hidden="true">
                  {initials(a.who)}
                </span>
                <div className="activity-list__body">
                  <div>
                    <strong>{a.who}</strong> {a.what}
                  </div>
                  <div className="activity-list__when">{a.when}</div>
                </div>
                <span className={`badge badge--${a.status}`}>{statusLabel[a.status]}</span>
              </li>
            ))}
            {filtered.length === 0 ? (
              <li className="activity-list__empty">No activity matches &ldquo;{query}&rdquo;.</li>
            ) : null}
          </ul>
        </Card>

        <div className="stack">
          <Card title="Quick actions" subtitle="Common tasks for your team">
            <div className="quick-actions">
              <Button variant="primary" fullWidth>
                Invite teammates
              </Button>
              <Button variant="secondary" fullWidth>
                Create workspace
              </Button>
              <Button variant="subtle" fullWidth>
                Open documentation
              </Button>
            </div>
          </Card>
          <Card
            title="Plan usage"
            subtitle="Business plan, renews Dec 1"
            footer={
              <div className="card-footer-row">
                <span className="muted">68% of seats used</span>
                <Button variant="subtle" size="small">
                  Manage plan
                </Button>
              </div>
            }
          >
            <div className="usage">
              <div className="usage__row">
                <span>Seats</span>
                <span className="muted">34 / 50</span>
              </div>
              <div className="meter" role="meter" aria-valuenow={68} aria-valuemin={0} aria-valuemax={100} aria-label="Seats used">
                <span className="meter__fill" style={{ width: '68%' }} />
              </div>
              <div className="usage__row">
                <span>API calls</span>
                <span className="muted">1.2M / 2M</span>
              </div>
              <div className="meter" role="meter" aria-valuenow={60} aria-valuemin={0} aria-valuemax={100} aria-label="API calls used">
                <span className="meter__fill" style={{ width: '60%' }} />
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
