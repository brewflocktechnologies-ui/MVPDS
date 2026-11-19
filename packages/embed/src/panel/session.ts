/**
 * The one place the panel decides whether to accept a session token from the
 * loader. The protocol has already checked the sender (exact parent origin and
 * window) and the token's shape.
 *
 * TODO(Phase 3, real auth): the token becomes a short-lived JWT minted by the
 * tenant backend. Verify its signature and expiry, and require its `origin`
 * claim to equal `boundOrigin` (the parent origin the panel verified at
 * startup); reject otherwise, and ask for a fresh token before expiry.
 */
export function acceptSessionToken(token: string, boundOrigin: string): boolean {
  void boundOrigin; // Phase 3: compare with the JWT `origin` claim.
  return token.length > 0;
}
