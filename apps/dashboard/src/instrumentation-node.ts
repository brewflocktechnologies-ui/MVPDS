/**
 * Validates the embed platform's configuration when the server starts. A production
 * server without a signing key or a platform origin exits instead of serving (Next
 * would otherwise keep running and answer every request with a 500).
 */
import { embedConfig } from './server/embed/config';

try {
  embedConfig(process.env);
} catch (error) {
  console.error(`[startup] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
