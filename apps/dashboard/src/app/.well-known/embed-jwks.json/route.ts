import { embedApi } from '../../../server/embed/platform';

/** The platform's public signing keys (no private material), cacheable and readable from any origin. */
export const GET = async (request: Request) => (await embedApi()).jwks(request);
export const HEAD = GET;
