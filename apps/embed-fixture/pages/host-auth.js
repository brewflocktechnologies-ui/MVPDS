// The host page's side of embed auth: `getToken()` asks the host's own
// backend (same origin) for an embed JWT. The backend holds the tenant secret
// and calls the platform's token endpoint; the page only ever sees the
// short-lived token. Tokens are single use (one panel session each), so the
// page fetches a new one on every call instead of caching. `data-tenant` picks
// which of the fixture's host sites this page plays (default acme).
(() => {
  const tenant = document.currentScript?.dataset.tenant ?? 'acme';
  window.dsChatTokenRequests = 0;
  window.dsChat = {
    getToken: async () => {
      window.dsChatTokenRequests += 1;
      const response = await fetch(`/host-api/embed-token?tenant=${encodeURIComponent(tenant)}`, { method: 'POST', credentials: 'same-origin' });
      return response.ok ? (await response.json()).token : undefined;
    },
  };
})();
