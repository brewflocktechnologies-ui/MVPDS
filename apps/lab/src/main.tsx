import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
// Tenant design systems published on the platform, loaded by the dev server (see vite.config.ts); empty when off.
import platformCatalog from 'virtual:ds-platform-catalog';
// tokens.css of every built-in design system, keyed on the data-ds-system / data-ds-mode
// attributes the inline init script sets before paint. Must load before any other CSS.
import '@ds/tokens/css/all.css';
import '@ds/react/styles.css';
import './styles/app.css';
// Registers the @ds/lit tags once, for the Parity page.
import '@ds/lit/define';
import { App } from './App';
import { injectPlatformStyle } from '@ds/platform-client/browser';
import { ensureTenantSelection, isTenantScoped, PlatformCatalogProvider } from './platform';

const STORAGE_KEY = 'mvpds';
const tenantSystems = platformCatalog.systems.map((s) => s.system);
const tenantScoped = isTenantScoped(platformCatalog);
// The platform tenants' tokens.css and web fonts, on the page like any built-in system's.
injectPlatformStyle(platformCatalog);
if (tenantScoped) ensureTenantSelection(STORAGE_KEY, platformCatalog.systems.map((s) => s.id), platformCatalog.defaultSystem);
// A tenant-scoped run offers only that tenant; otherwise the platform's tenants join the built-in systems.
const systems = tenantScoped ? tenantSystems : [...builtInSystems, ...tenantSystems];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <PlatformCatalogProvider catalog={platformCatalog}>
        <DesignSystemProvider systems={systems} scope="document" storageKey={STORAGE_KEY}>
          <App />
        </DesignSystemProvider>
      </PlatformCatalogProvider>
    </BrowserRouter>
  </StrictMode>,
);
