/** React bindings for the token engine (`@ds/engine/react`). */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  colorModeList,
  type CanonicalTokenMap,
  type ColorMode,
  type ColorModeMeta,
  type ColorModePreference,
  type DesignSystem,
} from '@ds/tokens';
import {
  applySelection,
  applyTokens,
  getSystemMode,
  readSelection,
  resolveMode,
  resolveTokens,
  watchSystemMode,
  writeSelection,
} from './core';

export interface DesignSystemContextValue {
  /** The selected design system (data: manifest + tokens). */
  system: DesignSystem;
  /** The mode actually rendered (system preference resolved). */
  mode: ColorMode;
  /** What the user chose: light, dark or system. */
  modePreference: ColorModePreference;
  setSystem: (id: string) => void;
  setModePreference: (mode: ColorModePreference) => void;
  /** Resolved canonical tokens for the current system and mode. */
  tokens: CanonicalTokenMap;
  systems: DesignSystem[];
  modes: ColorModeMeta[];
}

const DesignSystemContext = createContext<DesignSystemContextValue | null>(null);

export interface DesignSystemProviderProps {
  /** Initial (uncontrolled) or current (controlled) design-system id. Defaults to `default`. */
  system?: string;
  /** Initial (uncontrolled) or current (controlled) colour-mode preference. Defaults to `system`. */
  mode?: ColorModePreference;
  onSystemChange?: (id: string) => void;
  onModeChange?: (mode: ColorModePreference) => void;
  /** Design systems that can be selected (e.g. `builtInSystems` from `@ds/tokens/catalog`, or loaded from the store). */
  systems: DesignSystem[];
  /**
   * `document`: attributes go on <html>; the page's tokens.css supplies values (apps).
   * `local`: attributes and inline tokens go on a wrapping <div class="ds-root"> (Storybook, previews).
   */
  scope?: 'document' | 'local';
  /** Write tokens inline on the target. Defaults to true for `local`, false for `document`. */
  inlineTokens?: boolean;
  /**
   * Persist `{ system, mode }` to localStorage under this key (document scope, client-rendered apps).
   * Server-rendered apps pass `system`/`mode` from the request (cookie) instead.
   */
  storageKey?: string;
  children: ReactNode;
}

/**
 * Tracks the OS colour scheme live, so `system` follows changes without reload.
 * The server snapshot is `light`; React reconciles after hydration without a mismatch.
 */
export function useSystemColorMode(): ColorMode {
  return useSyncExternalStore(watchSystemMode, getSystemMode, () => 'light');
}

export function DesignSystemProvider({
  system: systemProp,
  mode: modeProp,
  onSystemChange,
  onModeChange,
  systems,
  scope = 'document',
  inlineTokens = scope === 'local',
  storageKey,
  children,
}: DesignSystemProviderProps) {
  const byId = useMemo(() => new Map(systems.map((s) => [s.manifest.id, s])), [systems]);
  const stored = useMemo(() => (storageKey ? readSelection(storageKey, (id) => byId.has(id)) : {}), [storageKey, byId]);
  const [systemState, setSystemState] = useState<string>(systemProp ?? stored.system ?? 'default');
  const [modeState, setModeState] = useState<ColorModePreference>(modeProp ?? stored.mode ?? 'system');
  const systemMode = useSystemColorMode();

  // Controlled props win when supplied.
  const systemId = systemProp ?? systemState;
  const modePreference = modeProp ?? modeState;
  const mode = resolveMode(modePreference, systemMode);
  const system = byId.get(systemId) ?? byId.get('default') ?? systems[0];
  if (!system) throw new Error('DesignSystemProvider needs at least one design system');
  useEffect(() => {
    if (system.manifest.id !== systemId) console.warn(`[ds] unknown design system "${systemId}"; showing "${system.manifest.id}"`);
  }, [system, systemId]);

  const setSystem = useCallback(
    (next: string) => {
      setSystemState(next);
      onSystemChange?.(next);
    },
    [onSystemChange],
  );
  const setModePreference = useCallback(
    (next: ColorModePreference) => {
      setModeState(next);
      onModeChange?.(next);
    },
    [onModeChange],
  );

  const tokens = useMemo(() => resolveTokens(system, mode), [system, mode]);
  const localRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const target = scope === 'document' ? document.documentElement : localRef.current;
    if (!target) return;
    applySelection(target, system.manifest.id, mode);
    if (inlineTokens) applyTokens(target, tokens);
  }, [scope, inlineTokens, system, mode, tokens]);

  useLayoutEffect(() => {
    if (storageKey && scope === 'document') writeSelection(storageKey, { system: system.manifest.id, mode: modePreference });
  }, [storageKey, scope, system, modePreference]);

  const value = useMemo<DesignSystemContextValue>(
    () => ({ system, mode, modePreference, setSystem, setModePreference, tokens, systems, modes: colorModeList }),
    [system, mode, modePreference, setSystem, setModePreference, tokens, systems],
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
