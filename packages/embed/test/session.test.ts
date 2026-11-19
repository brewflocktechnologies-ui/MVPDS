import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PanelSession, REFRESH_BEFORE_EXPIRY_MS, type AuthState } from '../src/panel/session';

const ENDPOINT = new URL('https://cdn.example/api/embed/session');
const ORIGIN = 'https://shop.example';
const T0 = 1_800_000_000_000;
const exp = (inMs: number) => (T0 + inMs) / 1000;

/** A session endpoint that accepts tokens named in `valid` (token → exp) and answers 401 otherwise. */
function server(valid: Record<string, number>) {
  return vi.fn(async (_url: URL | RequestInfo, init?: RequestInit) => {
    const token = new Headers(init?.headers).get('authorization')?.replace(/^Bearer /, '') ?? '';
    if (!(token in valid)) return new Response('{"error":"invalid_token"}', { status: 401 });
    return Response.json({ tenant: 'acme', sub: 'user-1', name: 'Ada', exp: valid[token] });
  });
}

function setup(fetch: ReturnType<typeof server>) {
  const requests: boolean[] = [];
  const states: AuthState['status'][] = [];
  const session = new PanelSession({
    endpoint: ENDPOINT,
    origin: ORIGIN,
    system: 'acme--fluent2',
    requestToken: (refresh) => requests.push(refresh),
    onChange: (state) => states.push(state.status),
    fetch: fetch as unknown as typeof globalThis.fetch,
    now: () => Date.now(),
  });
  return { session, requests, states };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe('PanelSession', () => {
  it('asks for a token, then checks it with the bound origin and system, the token only in the Authorization header', async () => {
    const fetch = server({ good: exp(15 * 60_000) });
    const { session, requests } = setup(fetch);
    session.start();
    expect(requests).toEqual([false]);
    expect(session.state).toEqual({ status: 'connecting' });

    await session.accept('good');
    expect(session.state).toEqual({ status: 'authenticated', session: { tenant: 'acme', sub: 'user-1', name: 'Ada', exp: exp(15 * 60_000) } });
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe(ENDPOINT.href);
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error' });
    expect(JSON.parse(init!.body as string)).toEqual({ origin: ORIGIN, system: 'acme--fluent2' });
    expect(String(url)).not.toContain('good');
  });

  it('a rejected token (e.g. expired) triggers one refresh; a good refreshed token signs in', async () => {
    const { session, requests, states } = setup(server({ fresh: exp(15 * 60_000) }));
    await session.accept('expired');
    expect(requests).toEqual([true]);
    expect(session.state.status).toBe('connecting');
    await session.accept('fresh');
    expect(states).toEqual(['authenticated']);
  });

  it('signs out when the refreshed token is rejected too (tampered, wrong origin, …), without asking again', async () => {
    const { session, requests } = setup(server({}));
    await session.accept('tampered');
    await session.accept('tampered-again');
    expect(requests).toEqual([true]);
    expect(session.state).toEqual({ status: 'unauthenticated' });
  });

  it('treats a network failure or a malformed answer like a rejection', async () => {
    const failing = vi.fn(async () => {
      throw new TypeError('network down');
    });
    const { session, requests } = setup(failing as unknown as ReturnType<typeof server>);
    await session.accept('any');
    expect(requests).toEqual([true]);

    const malformed = vi.fn(async () => Response.json({ tenant: 'acme' }));
    const other = setup(malformed as unknown as ReturnType<typeof server>);
    await other.session.accept('any');
    expect(other.requests).toEqual([true]);
  });

  it('signs out when the host has no token', () => {
    const { session } = setup(server({}));
    session.unavailable();
    expect(session.state).toEqual({ status: 'unauthenticated' });
  });

  it('refreshes shortly before expiry, and stays signed in with the new token', async () => {
    const lifetime = 15 * 60_000;
    const { session, requests } = setup(server({ first: exp(lifetime), second: exp(2 * lifetime) }));
    await session.accept('first');
    vi.advanceTimersByTime(lifetime - REFRESH_BEFORE_EXPIRY_MS - 1);
    expect(requests).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(requests).toEqual([true]);
    await session.accept('second');
    vi.advanceTimersByTime(REFRESH_BEFORE_EXPIRY_MS); // the first token's expiry passes harmlessly
    expect(session.state.status).toBe('authenticated');
    expect(requests).toEqual([true]);
  });

  it('at expiry without a new token, the session ends and asks once more, then signs out', async () => {
    const { session, requests, states } = setup(server({ only: exp(10 * 60_000) }));
    await session.accept('only');
    vi.advanceTimersByTime(10 * 60_000);
    expect(requests).toEqual([true, true]); // proactive refresh, then at expiry
    expect(session.state.status).toBe('connecting');
    await session.accept('expired-now'); // the host had nothing better
    expect(states).toEqual(['authenticated', 'connecting', 'unauthenticated']);
  });

  it('a host returning its cached token on refresh gets no refresh loop', async () => {
    const { session, requests } = setup(server({ cached: exp(30_000) }));
    await session.accept('cached'); // already inside the refresh window
    await session.accept('cached');
    vi.advanceTimersByTime(29_999);
    expect(requests).toEqual([]);
  });

  it('a slow check for an older token cannot overwrite a newer outcome', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const fetch = server({ old: exp(15 * 60_000) });
    const slow = vi.fn(async (url: URL | RequestInfo, init?: RequestInit) => {
      await gate;
      return fetch(url, init);
    });
    const { session } = setup(slow as unknown as ReturnType<typeof server>);
    const pending = session.accept('old');
    session.unavailable();
    release();
    await pending;
    expect(session.state).toEqual({ status: 'unauthenticated' });
  });
});
