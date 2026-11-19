import { useMemo, useState } from 'react';
import { Card, Input } from '@ds/components';
import { resolveTokensDetailed, useDesignSystem, type ResolvedToken } from '@ds/engine';
import { canonicalDomains, canonicalTokens, type CanonicalDomain } from '@ds/tokens';

const tokenMeta = new Map<string, { domain: CanonicalDomain; type: string; description: string }>(
  canonicalTokens.map((d) => [d.name, { domain: d.domain, type: d.type, description: d.description }]),
);

export function TokenInspectorPage() {
  const { theme, tenant, themes, tenants } = useDesignSystem();
  const [filter, setFilter] = useState('');

  const themeMeta = themes.find((t) => t.id === theme);
  const tenantMeta = tenants.find((t) => t.id === tenant);
  const resolved = useMemo(() => resolveTokensDetailed(theme, tenant), [theme, tenant]);

  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const matches = (t: ResolvedToken) =>
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.cssVar.toLowerCase().includes(q) ||
      String(t.value).toLowerCase().includes(q) ||
      (tokenMeta.get(t.name)?.domain.toLowerCase().includes(q) ?? false);
    return canonicalDomains
      .map((domain) => ({
        domain,
        tokens: resolved.filter((t) => tokenMeta.get(t.name)?.domain === domain && matches(t)),
      }))
      .filter((g) => g.tokens.length > 0);
  }, [resolved, filter]);

  const overrideCount = resolved.filter((t) => t.source === 'tenant').length;
  const shownCount = groups.reduce((n, g) => n + g.tokens.length, 0);

  return (
    <div className="page" data-testid="page-tokens">
      <div className="page__header">
        <div>
          <h1 className="page__title">Token Inspector</h1>
          <p className="page__subtitle">
            Every canonical semantic token, resolved live for the current theme and tenant.
          </p>
        </div>
      </div>

      <section className="summary-grid" aria-label="Current resolution">
        <Card className="summary">
          <div className="kpi__label">Theme</div>
          <div className="summary__value" data-testid="inspector-theme">
            {themeMeta?.label ?? theme}
          </div>
          <div className="kpi__note">Adapter: {themeMeta?.adapter}</div>
        </Card>
        <Card className="summary">
          <div className="kpi__label">Tenant</div>
          <div className="summary__value" data-testid="inspector-tenant">
            {tenantMeta?.name ?? tenant}
          </div>
          <div className="kpi__note">{tenantMeta?.tagline}</div>
        </Card>
        <Card className="summary">
          <div className="kpi__label">Tokens</div>
          <div className="summary__value">{resolved.length}</div>
          <div className="kpi__note">
            {overrideCount} overridden by tenant, {resolved.length - overrideCount} from theme
          </div>
        </Card>
      </section>

      <div className="inspector-filter">
        <Input
          label="Filter tokens"
          placeholder="e.g. brand, radius, --ds-color"
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          hint={`Showing ${shownCount} of ${resolved.length} tokens`}
          data-testid="token-filter"
        />
      </div>

      {groups.map((g) => (
        <Card key={g.domain} title={g.domain} subtitle={`${g.tokens.length} tokens`} padding="none" className="token-card">
          <div className="table-scroll">
            <table className="token-table">
              <thead>
                <tr>
                  <th scope="col">Canonical name</th>
                  <th scope="col">CSS variable</th>
                  <th scope="col">Resolved value</th>
                  <th scope="col">Source</th>
                </tr>
              </thead>
              <tbody>
                {g.tokens.map((t) => {
                  const meta = tokenMeta.get(t.name);
                  return (
                    <tr key={t.name} data-testid={`token-row-${t.name}`}>
                      <td>
                        <div className="token-name">{t.name}</div>
                        <div className="token-desc">{meta?.description}</div>
                      </td>
                      <td>
                        <code className="code">{t.cssVar}</code>
                      </td>
                      <td>
                        <div className="token-value">
                          {meta?.type === 'color' ? (
                            <span className="swatch" style={{ background: `var(${t.cssVar})` }} aria-hidden="true" />
                          ) : null}
                          <code className="code" data-testid={`token-value-${t.name}`}>
                            {t.value}
                          </code>
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${t.source === 'tenant' ? 'badge--warning' : 'badge--neutral'}`}>
                          {t.source}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
      {groups.length === 0 ? <p className="muted">No tokens match &ldquo;{filter}&rdquo;.</p> : null}
    </div>
  );
}
