import { NavLink, Route, Routes } from 'react-router-dom';
import { useDesignSystem } from '@ds/engine';
import { ModeSwitcher, ThemeSwitcher, TenantSwitcher } from './components/Switchers';
import { DashboardPage } from './pages/Dashboard';
import { SettingsPage } from './pages/Settings';
import { TokenInspectorPage } from './pages/TokenInspector';
import './styles/shell.css';

const navItems = [
  { to: '/', label: 'Dashboard', testId: 'nav-dashboard', end: true },
  { to: '/settings', label: 'Settings', testId: 'nav-settings', end: false },
  { to: '/tokens', label: 'Token Inspector', testId: 'nav-tokens', end: false },
];

export function App() {
  const { tenant, tenants } = useDesignSystem();
  const tenantName = tenants.find((t) => t.id === tenant)?.name ?? tenant;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__brand">
          <span className="app-header__logo" aria-hidden="true">
            {tenantName.charAt(0)}
          </span>
          <div className="app-header__titles">
            <span className="app-header__tenant" data-testid="tenant-name">
              {tenantName}
            </span>
            <span className="app-header__product">Insights Cloud</span>
          </div>
        </div>
        <nav className="app-nav" aria-label="Primary">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              data-testid={item.testId}
              className={({ isActive }) => `app-nav__link${isActive ? ' app-nav__link--active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="app-header__switchers">
          <ThemeSwitcher />
          <TenantSwitcher />
          <ModeSwitcher />
        </div>
      </header>
      <main className="app-main">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/tokens" element={<TokenInspectorPage />} />
          <Route path="*" element={<DashboardPage />} />
        </Routes>
      </main>
    </div>
  );
}
