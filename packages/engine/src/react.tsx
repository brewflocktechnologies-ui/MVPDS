import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  tenantIds,
  tenantList,
  themeIds,
  themeList,
  type CanonicalTokenMap,
  type TenantId,
  type TenantMeta,
  type ThemeId,
  type ThemeMeta,
} from '@ds/tokens';
import { applyTokens, resolveTokens } from './resolve';

export interface DesignSystemContextValue {
  theme: ThemeId;
  tenant: TenantId;
  setTheme: (theme: ThemeId) => void;
  setTenant: (tenant: TenantId) => void;
  /** Currently resolved canonical tokens. */
  tokens: CanonicalTokenMap;
  themes: ThemeMeta[];
  tenants: TenantMeta[];
}

const DesignSystemContext = createContext<DesignSystemContextValue | null>(null);

export interface DesignSystemProviderProps {
  /** Initial (uncontrolled) or current (controlled) theme. */
  theme?: ThemeId;
  tenant?: TenantId;
  onThemeChange?: (theme: ThemeId) => void;
  onTenantChange?: (tenant: TenantId) => void;
  /**
   * `document`: tokens are applied to <html> (apps).
   * `local`: tokens are applied to a wrapping <div> (Storybook, side-by-side previews).
   */
  scope?: 'document' | 'local';
  /** Persist the selection to localStorage under this key (document scope only). */
  storageKey?: string;
  children: ReactNode;
}

function readStored(storageKey: string | undefined): { theme?: ThemeId; tenant?: TenantId } {
  if (!storageKey || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { theme?: string; tenant?: string };
    return {
      theme: themeIds.includes(parsed.theme as ThemeId) ? (parsed.theme as ThemeId) : undefined,
      tenant: tenantIds.includes(parsed.tenant as TenantId) ? (parsed.tenant as TenantId) : undefined,
    };
  } catch {
    return {};
  }
}

export function DesignSystemProvider({
  theme: themeProp,
  tenant: tenantProp,
  onThemeChange,
  onTenantChange,
  scope = 'document',
  storageKey,
  children,
}: DesignSystemProviderProps) {
  const stored = useMemo(() => readStored(storageKey), [storageKey]);
  const [themeState, setThemeState] = useState<ThemeId>(themeProp ?? stored.theme ?? 'default');
  const [tenantState, setTenantState] = useState<TenantId>(tenantProp ?? stored.tenant ?? 'platform');

  // Controlled props win when supplied and changed.
  const theme = themeProp ?? themeState;
  const tenant = tenantProp ?? tenantState;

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

  const tokens = useMemo(() => resolveTokens(theme, tenant), [theme, tenant]);
  const localRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const target = scope === 'document' ? document.documentElement : localRef.current;
    if (!target) return;
    applyTokens(target, tokens);
    target.setAttribute('data-ds-theme', theme);
    target.setAttribute('data-ds-tenant', tenant);
  }, [scope, tokens, theme, tenant]);

  useLayoutEffect(() => {
    if (!storageKey || scope !== 'document') return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ theme, tenant }));
    } catch {
      /* storage unavailable: selection just isn't remembered */
    }
  }, [storageKey, scope, theme, tenant]);

  const value = useMemo<DesignSystemContextValue>(
    () => ({ theme, tenant, setTheme, setTenant, tokens, themes: themeList, tenants: tenantList }),
    [theme, tenant, setTheme, setTenant, tokens],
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
