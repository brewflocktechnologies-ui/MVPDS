// Stub auth (Phase 3 replaces it with a short-lived JWT minted by the tenant
// backend): the host page hands the widget a session token on request.
window.dsChatTokenRequests = 0;
window.dsChat = {
  getToken: async () => {
    window.dsChatTokenRequests += 1;
    return 'stub-session-token';
  },
};
