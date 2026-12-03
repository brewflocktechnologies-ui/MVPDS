import { Button } from '@ds/react';
import { useDesignSystem } from '@ds/engine/react';
import { useLabSelection } from '../selection';
import { usePlatformCatalog } from '../platform';

/**
 * Compact segmented tenant picker rendered in the header on every page: `Platform` (the built-in default) and the
 * tenants published on the platform (Studio) when the dev server could load them. In a tenant-scoped run only the
 * published tenant is offered.
 */
export function TenantSwitcher() {
  const { tenant, tenants, selectTenant } = useLabSelection();
  return (
    <div className="segmented" role="group" aria-label="Tenant">
      <span className="segmented__label">Tenant</span>
      {tenants.map((t) => (
        <Button
          key={t.id}
          size="small"
          variant={t.id === tenant.id ? 'primary' : 'subtle'}
          aria-pressed={t.id === tenant.id}
          data-testid={`tenant-option-${t.id}`}
          title={`${t.name}: ${t.description}`}
          onClick={() => selectTenant(t.id)}
        >
          {t.name}
        </Button>
      ))}
    </div>
  );
}

/**
 * Segmented Theme (design system) picker for the selected tenant's own systems, e.g. GitHub's default and its
 * high-contrast variant. Rendered only when the tenant has more than one system; nothing otherwise.
 */
export function ThemeSwitcher() {
  const { system, themes, setSystem } = useLabSelection();
  if (themes.length < 2) return null;
  return (
    <div className="segmented" role="group" aria-label="Theme" data-testid="theme-switcher">
      <span className="segmented__label">Theme</span>
      {themes.map((t) => (
        <Button
          key={t.id}
          size="small"
          variant={t.id === system.manifest.id ? 'primary' : 'subtle'}
          aria-pressed={t.id === system.manifest.id}
          data-testid={`theme-option-${t.id}`}
          onClick={() => setSystem(() => t.id)}
        >
          {t.label}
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
            data-testid={`mode-option-${m.id}`}
            title={detail}
            onClick={() => setModePreference(m.id)}
          >
            {m.label}
            {/* The name is the visible text ("System Light"; WCAG 2.5.3 label in name), the title the explanation. */}
            {isSystem && pressed ? (
              <span className="segmented__resolved" data-testid="mode-resolved">
                {' '}
                <span aria-hidden="true">·</span> {resolvedLabel}
              </span>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}
