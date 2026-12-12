import { useState } from 'react';
import { Button, Card, Input } from '@ds/react';
import { useDesignSystem } from '@ds/engine/react';
import { useLabSelection } from '../selection';

export function SettingsPage() {
  const { mode, modePreference, modes, setModePreference } = useDesignSystem();
  const { system, tenant, tenants, themes, selectTenant, setSystem } = useLabSelection();
  const [saved, setSaved] = useState(false);

  return (
    <div className="page" data-testid="page-settings">
      <div className="page__header">
        <div>
          <h1 className="page__title">Settings</h1>
          <p className="page__subtitle">Manage your profile and how the workspace looks.</p>
        </div>
      </div>

      <div className="settings-grid">
        <Card
          headingLevel={2}
          title="Profile"
          subtitle="This information is visible to your teammates."
          footer={
            <div className="card-footer-row card-footer-row--end">
              {saved ? <span className="muted">Changes saved</span> : null}
              <Button variant="secondary" onClick={() => setSaved(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => setSaved(true)}>
                Save changes
              </Button>
            </div>
          }
        >
          <form className="form-grid" onSubmit={(e) => e.preventDefault()}>
            <Input label="Full name" defaultValue="Alex Morgan" autoComplete="name" />
            <Input label="Job title" defaultValue="Head of Operations" />
            <Input
              label="Work email"
              type="email"
              defaultValue="alex.morgan@"
              error="Enter a complete email address, e.g. name@company.com"
            />
            <Input label="Phone" type="tel" placeholder="+1 555 0100" hint="Used only for account recovery." />
            <div className="form-grid__full">
              <Input label="Bio" placeholder="A short description" hint="Up to 160 characters." />
            </div>
            <Input label="Organisation ID" defaultValue="org_4821" disabled hint="Managed by your administrator." />
          </form>
        </Card>

        <Card headingLevel={2} title="Appearance" subtitle="Applied instantly across the whole app, without a reload.">
          <fieldset className="option-group">
            <legend className="option-group__legend">Tenant</legend>
            <div className="option-list">
              {tenants.map((t) => (
                <Button
                  key={t.id}
                  variant={t.id === tenant.id ? 'primary' : 'secondary'}
                  aria-pressed={t.id === tenant.id}
                  data-testid={`settings-tenant-${t.id}`}
                  className="option"
                  fullWidth
                  onClick={() => selectTenant(t.id)}
                >
                  <span className="option__text">
                    <span className="option__label">{t.name}</span>
                    <span className="option__description">{t.description}</span>
                  </span>
                </Button>
              ))}
            </div>
          </fieldset>
          {themes.length > 1 ? (
            <fieldset className="option-group">
              <legend className="option-group__legend">Theme</legend>
              <div className="option-list">
                {themes.map((t) => (
                  <Button
                    key={t.id}
                    variant={t.id === system.manifest.id ? 'primary' : 'secondary'}
                    aria-pressed={t.id === system.manifest.id}
                    data-testid={`settings-theme-${t.id}`}
                    className="option"
                    fullWidth
                    onClick={() => setSystem(() => t.id)}
                  >
                    <span className="option__text">
                      <span className="option__label">{t.label}</span>
                      <span className="option__description">{t.id}</span>
                    </span>
                  </Button>
                ))}
              </div>
            </fieldset>
          ) : null}
          <fieldset className="option-group">
            <legend className="option-group__legend">Colour mode</legend>
            <div className="option-list">
              {modes.map((m) => (
                <Button
                  key={m.id}
                  variant={m.id === modePreference ? 'primary' : 'secondary'}
                  aria-pressed={m.id === modePreference}
                  data-testid={`settings-mode-${m.id}`}
                  className="option"
                  fullWidth
                  onClick={() => setModePreference(m.id)}
                >
                  <span className="option__text">
                    <span className="option__label">{m.label}</span>
                    <span className="option__description">
                      {m.description}
                      {m.id === 'system' ? ` Currently ${mode}.` : null}
                    </span>
                  </span>
                </Button>
              ))}
            </div>
          </fieldset>
        </Card>
      </div>
    </div>
  );
}
