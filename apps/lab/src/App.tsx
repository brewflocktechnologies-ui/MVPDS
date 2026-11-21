import { NavLink, Route, Routes } from 'react-router-dom';
import { useLabSelection } from './selection';
import { CatalogNotice, ModeSwitcher, ThemeSwitcher, TenantSwitcher } from './components/Switchers';
import { isTenantScoped, usePlatformCatalog } from './platform';
import { DashboardPage } from './pages/Dashboard';
import { SettingsPage } from './pages/Settings';
import { TokenInspectorPage } from './pages/TokenInspector';
import { ParityPage } from './pages/Parity';
import './styles/shell.css';

const navItems = [
  { to: '/', label: 'Dashboard', testId: 'nav-dashboard', end: true },
  { to: '/settings', label: 'Settings', testId: 'nav-settings', end: false },
  { to: '/tokens', label: 'Token Inspector', testId: 'nav-tokens', end: false },
  { to: '/parity', label: 'Parity', testId: 'nav-parity', end: false },
];

export function App() {
  const { tenantName } = useLabSelection();
  // A tenant-scoped run (DS_SCOPE=tenant) offers only that tenant (the Tenant picker shows just it): no Theme picker.
  const tenantScoped = isTenantScoped(usePlatformCatalog());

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
          {tenantScoped ? null : <ThemeSwitcher />}
          <TenantSwitcher />
          <ModeSwitcher />
        </div>
      </header>
      <CatalogNotice />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/tokens" element={<TokenInspectorPage />} />
          <Route path="/parity" element={<ParityPage />} />
          <Route path="*" element={<DashboardPage />} />
        </Routes>
      </main>
    </div>
  );
}
