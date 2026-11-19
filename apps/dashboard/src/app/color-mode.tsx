'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { applySelection, getSystemMode, resolveMode, watchSystemMode } from '@ds/engine';
import { MODE_COOKIE } from '@ds/engine/next';
import type { ColorModePreference } from '@ds/tokens';

interface ColorModeContextValue {
  preference: ColorModePreference;
  setPreference: (preference: ColorModePreference) => void;
}

const ColorModeContext = createContext<ColorModeContextValue | null>(null);

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/**
 * Owns the colour-mode preference on the client. The server already rendered the
 * cookie's mode on <html> (and the inline script resolved `system`), so this only
 * reacts to changes: it flips `data-ds-mode` / `color-scheme` without a reload,
 * remembers the choice in the cookie, and follows the OS live while on `system`.
 */
export function ColorModeProvider({
  systemId,
  initialPreference,
  children,
}: {
  systemId: string;
  initialPreference: ColorModePreference;
  children: ReactNode;
}) {
  const [preference, setPreferenceState] = useState(initialPreference);

  useEffect(() => {
    const apply = (osMode = getSystemMode()) =>
      applySelection(document.documentElement, systemId, resolveMode(preference, osMode));
    apply();
    return preference === 'system' ? watchSystemMode(apply) : undefined;
  }, [systemId, preference]);

  const setPreference = useCallback((next: ColorModePreference) => {
    document.cookie = `${MODE_COOKIE}=${next}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
    setPreferenceState(next);
  }, []);

  const value = useMemo(() => ({ preference, setPreference }), [preference, setPreference]);
  return <ColorModeContext.Provider value={value}>{children}</ColorModeContext.Provider>;
}

export function useColorMode(): ColorModeContextValue {
  const ctx = useContext(ColorModeContext);
  if (!ctx) throw new Error('useColorMode must be used inside <ColorModeProvider>');
  return ctx;
}
