import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  colorModeList,
  colorModePreferences,
  tenantIds,
  tenantList,
  themeIds,
  themeList,
  type CanonicalTokenMap,
  type ColorMode,
  type ColorModeMeta,
  type ColorModePreference,
  type TenantId,
  type TenantMeta,
  type ThemeId,
  type ThemeMeta,
} from '@ds/tokens';
import { applyTokens, resolveTokens } from './resolve';

export interface DesignSystemContextValue {
  theme: ThemeId;
  tenant: TenantId;
  /** The mode actually rendered (system preference resolved). */
  mode: ColorMode;
  /** What the user chose: light, dark or system. */
  modePreference: ColorModePreference;
  setTheme: (theme: ThemeId) => void;
  setTenant: (tenant: TenantId) => void;
  setModePreference: (mode: ColorModePreference) => void;
  /** Currently resolved canonical tokens. */
  tokens: CanonicalTokenMap;
  themes: ThemeMeta[];
  tenants: TenantMeta[];
  modes: ColorModeMeta[];
}

const DesignSystemContext = createContext<DesignSystemContextValue | null>(null);

export interface DesignSystemProviderProps {
  /** Initial (uncontrolled) or current (controlled) theme. */
  theme?: ThemeId;
  tenant?: TenantId;
  /** Initial (uncontrolled) or current (controlled) colour-mode preference. Defaults to `system`. */
  mode?: ColorModePreference;
  onThemeChange?: (theme: ThemeId) => void;
  onTenantChange?: (tenant: TenantId) => void;
  onModeChange?: (mode: ColorModePreference) => void;
  /**
   * `document`: tokens are applied to <html> (apps).
   * `local`: tokens are applied to a wrapping <div> (Storybook, side-by-side previews).
   */
  scope?: 'document' | 'local';
  /** Persist the selection to localStorage under this key (document scope only). */
  storageKey?: string;
  children: ReactNode;
}

interface Stored {
  theme?: ThemeId;
  tenant?: TenantId;
  mode?: ColorModePreference;
}

function readStored(storageKey: string | undefined): Stored {
  if (!storageKey || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return {
      theme: themeIds.includes(parsed.theme as ThemeId) ? (parsed.theme as ThemeId) : undefined,
      tenant: tenantIds.includes(parsed.tenant as TenantId) ? (parsed.tenant as TenantId) : undefined,
      mode: colorModePreferences.includes(parsed.mode as ColorModePreference)
        ? (parsed.mode as ColorModePreference)
        : undefined,
    };
  } catch {
    return {};
  }
}

const DARK_QUERY = '(prefers-color-scheme: dark)';

function getSystemMode(): ColorMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light';
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

/** Tracks the OS colour scheme live, so `system` follows changes without reload. */
export function useSystemColorMode(): ColorMode {
  const [mode, setMode] = useState<ColorMode>(getSystemMode);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(DARK_QUERY);
    const onChange = () => setMode(mql.matches ? 'dark' : 'light');
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return mode;
}

export function DesignSystemProvider({
  theme: themeProp,
  tenant: tenantProp,
  mode: modeProp,
  onThemeChange,
  onTenantChange,
  onModeChange,
  scope = 'document',
  storageKey,
  children,
}: DesignSystemProviderProps) {
  const stored = useMemo(() => readStored(storageKey), [storageKey]);
  const [themeState, setThemeState] = useState<ThemeId>(themeProp ?? stored.theme ?? 'default');
  const [tenantState, setTenantState] = useState<TenantId>(tenantProp ?? stored.tenant ?? 'platform');
  const [modeState, setModeState] = useState<ColorModePreference>(modeProp ?? stored.mode ?? 'system');
  const systemMode = useSystemColorMode();

  // Controlled props win when supplied.
  const theme = themeProp ?? themeState;
  const tenant = tenantProp ?? tenantState;
  const modePreference = modeProp ?? modeState;
  const mode: ColorMode = modePreference === 'system' ? systemMode : modePreference;

  const setTheme = useCallback(
    (next: ThemeId) => {
      setThemeState(next);
      onThemeChange?.(next);
    },
    [onThemeChange],
  );
  const setTenant = useCallback(
    (next: TenantId) => {
      setTenantState(next);
      onTenantChange?.(next);
    },
    [onTenantChange],
  );
  const setModePreference = useCallback(
    (next: ColorModePreference) => {
      setModeState(next);
      onModeChange?.(next);
    },
    [onModeChange],
  );

  const tokens = useMemo(() => resolveTokens(theme, tenant, mode), [theme, tenant, mode]);
  const localRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const target = scope === 'document' ? document.documentElement : localRef.current;
    if (!target) return;
    applyTokens(target, tokens);
    target.setAttribute('data-ds-theme', theme);
    target.setAttribute('data-ds-tenant', tenant);
    target.setAttribute('data-ds-mode', mode);
    // Native controls, scrollbars and the default canvas follow the mode too.
    target.style.colorScheme = mode;
  }, [scope, tokens, theme, tenant, mode]);

  useLayoutEffect(() => {
    if (!storageKey || scope !== 'document') return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ theme, tenant, mode: modePreference }));
    } catch {
      /* storage unavailable: selection just isn't remembered */
    }
  }, [storageKey, scope, theme, tenant, modePreference]);

  const value = useMemo<DesignSystemContextValue>(
    () => ({
      theme,
      tenant,
      mode,
      modePreference,
      setTheme,
      setTenant,
      setModePreference,
      tokens,
      themes: themeList,
      tenants: tenantList,
      modes: colorModeList,
    }),
    [theme, tenant, mode, modePreference, setTheme, setTenant, setModePreference, tokens],
  );

  return (
    <DesignSystemContext.Provider value={value}>
      {scope === 'local' ? (
        <div ref={localRef} className="ds-root">
          {children}
        </div>
      ) : (
        children
      )}
    </DesignSystemContext.Provider>
  );
}

export function useDesignSystem(): DesignSystemContextValue {
  const ctx = useContext(DesignSystemContext);
  if (!ctx) throw new Error('useDesignSystem must be used inside <DesignSystemProvider>');
  return ctx;
}
