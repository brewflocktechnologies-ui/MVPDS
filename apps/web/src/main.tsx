import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { DesignSystemProvider } from '@ds/engine';
import '@ds/components/base.css';
import './styles/app.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <DesignSystemProvider scope="document" storageKey="mvpds">
        <App />
      </DesignSystemProvider>
    </BrowserRouter>
  </StrictMode>,
);
