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
