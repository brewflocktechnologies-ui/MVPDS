// Custom Elements Manifest (`pnpm --filter @ds/lit build` → dist/custom-elements.json),
// for IDEs, docs and Storybook. Tag names come from each class's `@tagname` JSDoc.

/** Every `path` / `module` in the manifest, rewritten from a TS source to the JS module the package ships. */
function toShippedModule(node) {
  if (Array.isArray(node)) return node.forEach(toShippedModule);
  if (!node || typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node)) {
    if ((key === 'path' || key === 'module') && typeof value === 'string') {
      node[key] = value.replace(/^\/?src\//, 'dist/').replace(/\.ts$/, '.js');
    } else {
      toShippedModule(value);
    }
  }
}

export default {
  globs: ['src/**/*.ts'],
  exclude: ['src/**/*.d.ts', 'src/**/*.stories.ts'],
  outdir: 'dist',
  litelement: true,
  plugins: [
    {
      name: 'ds-shipped-module-paths',
      packageLinkPhase({ customElementsManifest }) {
        for (const mod of customElementsManifest.modules) {
          // The analyzer reports the fallback alias class in scoped-elements.ts
          // (`customElements.define(tag, class extends …)`) as an element named "tag".
          mod.declarations = mod.declarations?.filter((d) => !d.name.startsWith('anonymous_'));
        }
        toShippedModule(customElementsManifest.modules);
      },
    },
  ],
};
