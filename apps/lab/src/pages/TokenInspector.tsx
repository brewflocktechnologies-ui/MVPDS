import { useMemo, useState } from 'react';
import { Card, Input } from '@ds/react';
import { resolveTokensDetailed, type ResolvedTokenRow } from '@ds/engine';
import { useDesignSystem } from '@ds/engine/react';
import { useLabSelection } from '../selection';
import {
  canonicalDomains,
  canonicalTokens,
  contrastPairs,
  contrastRatio,
  cssVar,
  type CanonicalDomain,
  type CanonicalTokenName,
} from '@ds/tokens';

const tokenMeta = new Map<string, { domain: CanonicalDomain; type: string; description: string }>(
  canonicalTokens.map((d) => [d.name, { domain: d.domain, type: d.type, description: d.description }]),
);

export function TokenInspectorPage() {
  const { system, mode, modePreference, tokens } = useDesignSystem();
  const { preset: theme, tenant, presetMeta: themeMeta, tenantMeta } = useLabSelection();
  const [filter, setFilter] = useState('');

  const resolved = useMemo(() => resolveTokensDetailed(system, mode), [system, mode]);
  const contrast = useMemo(
    () =>
      contrastPairs.map((pair) => {
        const fg = tokens[pair.fg as CanonicalTokenName];
        const bg = tokens[pair.bg as CanonicalTokenName];
        const ratio = contrastRatio(fg, bg);
        return { ...pair, fgValue: fg, bgValue: bg, ratio, pass: ratio >= pair.min };
      }),
    [tokens],
  );
  const contrastFailures = contrast.filter((c) => !c.pass).length;

  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const matches = (t: ResolvedTokenRow) =>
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

  const authoredCount = resolved.filter((t) => t.origin === 'authored').length;
  const shownCount = groups.reduce((n, g) => n + g.tokens.length, 0);

  return (
    <div className="page" data-testid="page-tokens">
      <div className="page__header">
        <div>
          <h1 className="page__title">Token Inspector</h1>
          <p className="page__subtitle">
            Every canonical semantic token, resolved live for the current theme, tenant and colour mode.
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
          <div className="kpi__label">Colour mode</div>
          <div className="summary__value" data-testid="inspector-mode">
            {mode === 'dark' ? 'Dark' : 'Light'}
          </div>
          <div className="kpi__note">
            {modePreference === 'system' ? 'Following the system setting' : 'Chosen explicitly'}
          </div>
        </Card>
        <Card className="summary">
          <div className="kpi__label">Tokens</div>
          <div className="summary__value">{resolved.length}</div>
          <div className="kpi__note">
            {authoredCount} authored by {system.manifest.extends ? 'the tenant' : 'the preset'}, {resolved.length - authoredCount}{' '}
            {system.manifest.extends ? 'from the preset or derived' : 'derived'}
          </div>
        </Card>
      </section>

      <Card
        headingLevel={2}
        title="Contrast"
        subtitle={`WCAG AA checks for the pairs components render, resolved for this theme, tenant and ${mode} mode. ${
          contrastFailures === 0 ? 'All pass.' : `${contrastFailures} below minimum.`
        }`}
        padding="none"
        className="token-card"
      >
        <div className="table-scroll">
          <table className="token-table" data-testid="contrast-table">
            <thead>
              <tr>
                <th scope="col">Foreground</th>
                <th scope="col">Background</th>
                <th scope="col">Ratio</th>
                <th scope="col">Minimum</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {contrast.map((c, i) => (
                <tr key={`${c.fg}|${c.bg}`} data-testid={`contrast-row-${i}`} data-pass={c.pass}>
                  <td>
                    <div className="token-value">
                      <span className="swatch" style={{ background: cssVar(c.fg) }} aria-hidden="true" />
                      <div>
                        <div className="token-name">{c.fg}</div>
                        <code className="code">{c.fgValue}</code>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="token-value">
                      <span className="swatch" style={{ background: cssVar(c.bg) }} aria-hidden="true" />
                      <div>
                        <div className="token-name">{c.bg}</div>
                        <code className="code">{c.bgValue}</code>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="contrast-ratio" data-testid={`contrast-ratio-${i}`}>
                      {c.ratio.toFixed(2)}:1
                    </span>
                  </td>
                  <td>{c.min}:1</td>
                  <td>
                    <span className={`badge ${c.pass ? 'badge--success' : 'badge--danger'}`}>
                      {c.pass ? 'Pass' : 'Fail'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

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
        <Card
          key={g.domain}
          headingLevel={2}
          title={g.domain}
          subtitle={`${g.tokens.length} tokens`}
          padding="none"
          className="token-card"
        >
          <div className="table-scroll">
            <table className="token-table">
              <thead>
                <tr>
                  <th scope="col">Canonical name</th>
                  <th scope="col">CSS variable</th>
                  <th scope="col">Resolved value</th>
                  <th scope="col">Origin</th>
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
                        <span
                          className={`badge ${t.origin === 'authored' && system.manifest.extends ? 'badge--warning' : 'badge--neutral'}`}
                        >
                          {t.origin}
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
