import { Button } from '@ds/react';
import { useDesignSystem } from '@ds/engine/react';
import { publishedTenantName, useLabSelection } from '../selection';
import { isTenantScoped, usePlatformCatalog } from '../platform';

/** Compact segmented preset ("theme") picker rendered in the header on every page. */
export function ThemeSwitcher() {
  const { preset, presets, setPreset } = useLabSelection();
  return (
    <div className="segmented" role="group" aria-label="Theme">
      <span className="segmented__label">Theme</span>
      {presets.map((t) => (
        <Button
          key={t.id}
          size="small"
          variant={t.id === preset ? 'primary' : 'subtle'}
          aria-pressed={t.id === preset}
          data-testid={`theme-option-${t.id}`}
          title={t.description}
          onClick={() => setPreset(t.id)}
        >
          {t.label}
        </Button>
      ))}
    </div>
  );
}

/**
 * Compact segmented tenant picker rendered in the header on every page: the fixture tenants (Platform, Acme,
 * Globex) and, after them, the tenants published on the platform (Studio) when the dev server could load them.
 * One picker, one group. In a tenant-scoped run only the published tenant is offered.
 */
export function TenantSwitcher() {
  const { tenant, tenants, setTenant, platformTenants, platformTenant, setPlatformTenant } = useLabSelection();
  const scoped = isTenantScoped(usePlatformCatalog());
  const fixtureIds = new Set(tenants.map((t) => t.id));
  return (
    <div className="segmented" role="group" aria-label="Tenant">
      <span className="segmented__label">Tenant</span>
      {scoped
        ? null
        : tenants.map((t) => (
            <Button
              key={t.id}
              size="small"
              variant={t.id === tenant ? 'primary' : 'subtle'}
              aria-pressed={t.id === tenant}
              data-testid={`tenant-option-${t.id}`}
              title={t.tagline}
              onClick={() => setTenant(t.id)}
            >
              {t.name}
            </Button>
          ))}
      {platformTenants.map((t) => (
        <Button
          key={`published-${t.id}`}
          size="small"
          variant={t.id === platformTenant?.id ? 'primary' : 'subtle'}
          aria-pressed={t.id === platformTenant?.id}
          data-testid={`platform-tenant-option-${t.id}`}
          title={`${t.tenant?.name ?? t.label} on ${t.tenant?.host ?? t.id}, version ${t.version}, published on the platform`}
          onClick={() => setPlatformTenant(t.id)}
        >
          {publishedTenantName(t, fixtureIds)}
        </Button>
      ))}
    </div>
  );
}

/** Why platform tenants are missing or incomplete (unreachable platform, wrong token, skipped systems). Silent when all is well or the feature is off. */
export function CatalogNotice() {
  const { status, error, warnings, systems } = usePlatformCatalog();
  if (status !== 'error' && warnings.length === 0) return null;
  return (
    <div className="catalog-notice" role="status" data-testid="catalog-notice">
      {status === 'error' ? <p>Platform tenants are unavailable: {error}</p> : null}
      {warnings.length > 0 ? (
        <p>
          Skipped {warnings.length} platform system(s): {warnings.join('; ')}
        </p>
      ) : null}
      {status === 'error' && systems.length > 0 ? <p>Showing the last tenants that loaded.</p> : null}
    </div>
  );
}

/**
 * Compact segmented colour-mode picker (Light / Dark / System). When System is
 * selected the resolved mode is shown next to it, and in its title / aria label.
 */
export function ModeSwitcher() {
  const { mode, modePreference, modes, setModePreference } = useDesignSystem();
  const resolvedLabel = mode === 'dark' ? 'Dark' : 'Light';
  return (
    <div className="segmented" role="group" aria-label="Colour mode" data-testid="mode-switcher">
      <span className="segmented__label">Mode</span>
      {modes.map((m) => {
        const pressed = m.id === modePreference;
        const isSystem = m.id === 'system';
        const detail = isSystem ? `${m.description} Currently ${resolvedLabel.toLowerCase()}.` : m.description;
        return (
          <Button
            key={m.id}
            size="small"
            variant={pressed ? 'primary' : 'subtle'}
            aria-pressed={pressed}
            aria-label={isSystem ? `System (currently ${resolvedLabel.toLowerCase()})` : undefined}
            data-testid={`mode-option-${m.id}`}
            title={detail}
            onClick={() => setModePreference(m.id)}
          >
            {m.label}
            {isSystem && pressed ? (
              <span className="segmented__resolved" data-testid="mode-resolved" aria-hidden="true">
                {' '}
                · {resolvedLabel}
              </span>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}
