/**
 * The panel's session: the one place it decides whether the visitor is signed
 * in. The protocol has already checked the sender (exact parent origin and
 * window) and the token's shape; the server checks the token itself.
 *
 * Each token from the loader goes to our session endpoint (same origin) with
 * the parent origin the panel bound at startup. The server verifies the JWT's
 * signature, issuer, audience, expiry, tenant (from the panel's design system)
 * and that its `origin` claim equals that bound origin.
 *
 * Refresh: shortly before `exp` the panel asks the loader for a new token
 * (`auth-refresh`, which calls the host's `getToken({ refresh: true })`). A
 * rejected token (401, expired, network failure) gets one refresh attempt;
 * if that fails too, or the host has no token, the panel is signed out.
 *
 * Tokens are held only for the request: never logged, put in a URL, or stored.
 */
import { isRecord } from '../config';

export interface SessionInfo {
  tenant: string;
  sub: string;
  name?: string;
  /** Seconds since the epoch. */
  exp: number;
}

export type AuthState = { status: 'connecting' } | { status: 'authenticated'; session: SessionInfo } | { status: 'unauthenticated' };

/** How long before `exp` the panel asks for a new token. */
export const REFRESH_BEFORE_EXPIRY_MS = 60_000;

export interface PanelSessionOptions {
  /** Our session endpoint (same origin as the panel). */
  endpoint: URL;
  /** The parent origin the panel verified at startup. */
  origin: string;
  /** The panel's design system: the server derives the expected tenant from it. */
  system: string;
  /** Asks the loader for a token: `token-request`, or `auth-refresh` when `refresh`. */
  requestToken: (refresh: boolean) => void;
  onChange: (state: AuthState) => void;
  fetch?: typeof fetch;
  /** Milliseconds since the epoch; tests only. */
  now?: () => number;
}

function isSessionInfo(value: unknown): value is SessionInfo {
  return (
    isRecord(value) &&
    typeof value.tenant === 'string' &&
    typeof value.sub === 'string' &&
    typeof value.exp === 'number' &&
    (value.name === undefined || typeof value.name === 'string')
  );
}

export class PanelSession {
  #state: AuthState = { status: 'connecting' };
  /** Bumped by every token or sign-out, so a slow check can't overwrite a newer outcome. */
  #generation = 0;
  #refreshAttempted = false;
  #timers: ReturnType<typeof setTimeout>[] = [];
  readonly #options: PanelSessionOptions;

  constructor(options: PanelSessionOptions) {
    this.#options = options;
  }

  get state(): AuthState {
    return this.#state;
  }

  /** Asks the loader for the first token. */
  start(): void {
    this.#options.requestToken(false);
  }

  /** A token arrived from the loader. */
  async accept(token: string): Promise<void> {
    const generation = ++this.#generation;
    const session = await this.#check(token);
    if (generation !== this.#generation) return;
    if (!session) {
      this.#retryOrSignOut();
      return;
    }
    this.#refreshAttempted = false;
    this.#set({ status: 'authenticated', session });
    this.#schedule(session.exp);
  }

  /** The host has no token for this visitor. */
  unavailable(): void {
    this.#generation++;
    this.#signOut();
  }

  async #check(token: string): Promise<SessionInfo | undefined> {
    const { endpoint, origin, system, fetch: send = fetch } = this.#options;
    try {
      const response = await send(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ origin, system }),
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
      });
      if (!response.ok) return undefined;
      const body: unknown = await response.json();
      return isSessionInfo(body) ? body : undefined;
    } catch {
      return undefined; // network failure: handled like a rejection; the error may quote the request, so it isn't logged
    }
  }

  #retryOrSignOut(): void {
    if (this.#refreshAttempted) {
      this.#signOut();
      return;
    }
    this.#refreshAttempted = true;
    this.#options.requestToken(true);
  }

  /** Refresh shortly before expiry; at expiry the session ends until a new token is accepted. */
  #schedule(exp: number): void {
    this.#clearTimers();
    const remaining = exp * 1000 - (this.#options.now ?? Date.now)();
    // A refreshed token that expires no later than the last (a host returning its cache) only gets the expiry timer.
    if (remaining > REFRESH_BEFORE_EXPIRY_MS) this.#timers.push(setTimeout(() => this.#options.requestToken(true), remaining - REFRESH_BEFORE_EXPIRY_MS));
    this.#timers.push(
      setTimeout(() => {
        this.#generation++;
        this.#set({ status: 'connecting' });
        this.#retryOrSignOut();
      }, Math.max(0, remaining)),
    );
  }

  #signOut(): void {
    this.#clearTimers();
    this.#set({ status: 'unauthenticated' });
  }

  #clearTimers(): void {
    for (const timer of this.#timers.splice(0)) clearTimeout(timer);
  }

  #set(state: AuthState): void {
    this.#state = state;
    this.#options.onChange(state);
  }
}
