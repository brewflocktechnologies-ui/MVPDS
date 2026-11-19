// Chunk the loader imports first on browsers without native scoped custom
// element registries (before Lit or any element definition loads).
import '@webcomponents/scoped-custom-element-registry';
