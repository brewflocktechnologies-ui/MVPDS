/**
 * @ds/token-compiler: bring-your-own design system → complete, gated, versioned
 * design system in the frozen format (proposal 001 §2.2, §3.3). Node only.
 */
export { compileDesignSystem, publish, PublishBlockedError } from './compile';
export type { CompileInput, CompileOptions, CompileReport, CompileResult } from './compile';
export { contrastGate, suggestFix, type ContrastGate, type Suggestion } from './gate';
export { generateBrandStates, generateDarkFromLight, generateFromSeed, type GeneratedMode, type GeneratedToken, type Seed } from './generate/generator';
export { mcuSpecVersion } from './generate/palette';
export { colorRoles } from './generate/roles';
export * from './importers';
export { shadcnToCanonical } from './importers/shadcn-map';
export { parseColorValue, sanitizeValue, valueTypes, type Sanitized, type ValueType } from './values/sanitize';
