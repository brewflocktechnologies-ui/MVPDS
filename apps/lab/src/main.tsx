import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
// tokens.css of every built-in design system, keyed on the data-ds-system / data-ds-mode
// attributes the inline init script sets before paint. Must load before any other CSS.
import '@ds/tokens/css/all.css';
import '@ds/react/styles.css';
import './styles/app.css';
// Registers the @ds/lit tags once, for the Parity page.
import '@ds/lit/define';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <DesignSystemProvider systems={builtInSystems} scope="document" storageKey="mvpds">
        <App />
      </DesignSystemProvider>
    </BrowserRouter>
  </StrictMode>,
);
