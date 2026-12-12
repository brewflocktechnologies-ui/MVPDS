import { lazy, Suspense, useEffect } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useLabSelection } from './selection';
import { CatalogNotice, ModeSwitcher, TenantSwitcher, ThemeSwitcher } from './components/Switchers';
import { DashboardPage } from './pages/Dashboard';
import { SettingsPage } from './pages/Settings';
import { TokenInspectorPage } from './pages/TokenInspector';
import './styles/shell.css';

// The Parity page brings the Lit components (see Parity.tsx): its own chunk, loaded when the route is opened.
const ParityPage = lazy(() => import('./pages/Parity').then((m) => ({ default: m.ParityPage })));

const navItems = [
  {
    to: '/',
    label: 'Dashboard',
    testId: 'nav-dashboard',
    end: true,
    description: 'Insights Cloud dashboard: revenue, active users, churn and open tickets for your workspace this month.',
  },
  {
    to: '/settings',
    label: 'Settings',
    testId: 'nav-settings',
    end: false,
    description: 'Insights Cloud settings: edit your profile and choose the tenant, theme and colour mode the workspace uses.',
  },
  {
    to: '/tokens',
    label: 'Token Inspector',
    testId: 'nav-tokens',
    end: false,
    description: 'Token Inspector: every canonical design token of the selected design system, with values and contrast checks.',
  },
  {
    to: '/parity',
    label: 'Parity',
    testId: 'nav-parity',
    end: false,
    description: 'Runtime parity: the same components in React and Lit, styled by the same design tokens, left to right and right to left.',
  },
];

/**
 * Keeps the page's meta description (index.html ships the Dashboard's, for the first paint) in step with the route.
 * Unknown paths render the Dashboard, so they get its description.
 */
function useRouteDescription() {
  const { pathname } = useLocation();
  useEffect(() => {
    const item = navItems.find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to))) ?? navItems[0];
    document.querySelector('meta[name="description"]')?.setAttribute('content', item.description);
  }, [pathname]);
}

export function App() {
  const { tenantName } = useLabSelection();
  useRouteDescription();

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
          <TenantSwitcher />
          <ThemeSwitcher />
          <ModeSwitcher />
        </div>
      </header>
      <CatalogNotice />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/tokens" element={<TokenInspectorPage />} />
          <Route
            path="/parity"
            element={
              <Suspense fallback={null}>
                <ParityPage />
              </Suspense>
            }
          />
          <Route path="*" element={<DashboardPage />} />
        </Routes>
      </main>
    </div>
  );
}
