// Custom Elements Manifest (`pnpm --filter @ds/lit build` → dist/custom-elements.json),
// for IDEs, docs and Storybook. Tag names come from each class's `@tagname` JSDoc.
export default {
  globs: ['src/**/*.ts'],
  exclude: ['src/**/*.d.ts'],
  outdir: 'dist',
  litelement: true,
};
