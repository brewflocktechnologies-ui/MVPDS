import { Button } from '@ds/components';
import { useDesignSystem } from '@ds/engine';

/** Compact segmented theme picker rendered in the header on every page. */
export function ThemeSwitcher() {
  const { theme, themes, setTheme } = useDesignSystem();
  return (
    <div className="segmented" role="group" aria-label="Theme">
      <span className="segmented__label">Theme</span>
      {themes.map((t) => (
        <Button
          key={t.id}
          size="small"
          variant={t.id === theme ? 'primary' : 'subtle'}
          aria-pressed={t.id === theme}
          data-testid={`theme-option-${t.id}`}
          title={t.description}
          onClick={() => setTheme(t.id)}
        >
          {t.label}
        </Button>
      ))}
    </div>
  );
}

/** Compact segmented tenant picker rendered in the header on every page. */
export function TenantSwitcher() {
  const { tenant, tenants, setTenant } = useDesignSystem();
  return (
    <div className="segmented" role="group" aria-label="Tenant">
      <span className="segmented__label">Tenant</span>
      {tenants.map((t) => (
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
