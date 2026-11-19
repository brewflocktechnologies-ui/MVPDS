// The host page's side of embed auth: `getToken()` asks the host's own
// backend (same origin) for an embed JWT. The backend holds the tenant secret
// and calls the platform's token endpoint; the page only ever sees the
// short-lived token. It is cached in memory and replaced on `refresh`.
window.dsChatTokenRequests = 0;
let cached;
window.dsChat = {
  getToken: async ({ refresh } = { refresh: false }) => {
    window.dsChatTokenRequests += 1;
    if (cached && !refresh) return cached;
    const response = await fetch('/host-api/embed-token', { method: 'POST', credentials: 'same-origin' });
    cached = response.ok ? (await response.json()).token : undefined;
    return cached;
  },
};
