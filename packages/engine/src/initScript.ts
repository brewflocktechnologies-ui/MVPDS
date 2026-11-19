/**
 * Pre-paint bootstrap (no imports, safe to load from vite.config / SSR).
 *
 * Returns a tiny script to inline in <head>. Before first paint it reads the stored
 * selection, resolves "system" via prefers-color-scheme, and sets data-ds-theme /
 * data-ds-tenant / data-ds-mode + color-scheme on <html>. Paired with
 * `@ds/tokens/css/all.css`, the first frame already has the right tokens: no flash.
 */
export function colorModeInitScript(storageKey: string, defaults = { theme: 'default', tenant: 'platform', mode: 'system' }): string {
  const key = JSON.stringify(storageKey);
  const d = JSON.stringify(defaults);
  return `(function(){try{var d=${d},s={};try{s=JSON.parse(localStorage.getItem(${key})||'{}')||{}}catch(e){}
var p=s.mode||d.mode,m=p==='system'?(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p;
var h=document.documentElement;h.setAttribute('data-ds-theme',s.theme||d.theme);h.setAttribute('data-ds-tenant',s.tenant||d.tenant);
h.setAttribute('data-ds-mode',m);h.style.colorScheme=m;}catch(e){}})();`;
}
