/**
 * The fixture's origins. Ports come from the environment so a second checkout
 * can run alongside (`EMBED_HOST_PORT=5274 EMBED_CDN_PORT=5275`); the
 * defaults are 5174 (host pages) and 5175 (our origin).
 */
const port = (name: string, fallback: number): number => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`${name} must be a TCP port`);
  return value;
};

export const HOST_PORT = port('EMBED_HOST_PORT', 5174);
export const CDN_PORT = port('EMBED_CDN_PORT', 5175);

/** The allow-listed host page origin. */
export const HOST_ORIGIN = `http://localhost:${HOST_PORT}`;
/** The same pages under an origin no tenant allows: a snippet copied to another site. */
export const FOREIGN_ORIGIN = `http://127.0.0.1:${HOST_PORT}`;
/** Our origin: embed build, design-system CDN, embed auth API, panel. */
export const CDN_ORIGIN = `http://localhost:${CDN_PORT}`;
/** The literal origin the committed pages use; rewritten to `CDN_ORIGIN` when serving. */
export const PAGES_CDN_ORIGIN = 'http://localhost:5175';
