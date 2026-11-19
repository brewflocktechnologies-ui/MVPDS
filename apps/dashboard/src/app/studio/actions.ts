'use server';

/**
 * Studio Server Actions. Every action:
 *  - is gated like the pages (404 unless the Studio is enabled), because an action
 *    can be invoked by POSTing its id to any route;
 *  - acts on the tenant of the request's Host only (no tenant id is ever read from the form);
 *  - validates its FormData server-side (validation.ts) before touching any state.
 * Next.js rejects Server Action requests whose Origin does not match the host.
 */
import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import type { DesignSystem } from '@ds/tokens';
import { PublishBlockedError } from '@ds/token-compiler';
import { DEFAULT_TENANT, type Tenant } from '../../tenants';
import { studioEnabled } from '../../server/config';
import { studio } from '../../server/design-systems';
import { requestTenant } from '../../server/request';
import { importInput, seedInput, templateInput } from '../../server/studio/inputs';
import { StudioError } from '../../server/studio/studio';
import {
  parseCreateTenant,
  parseDtcgImport,
  parseFix,
  parseFontUpload,
  parseMapping,
  parsePublish,
  parseRollback,
  parseSeed,
  parseShadcnImport,
  parseTemplate,
  type ActionState,
  type Parsed,
} from '../../server/studio/validation';

// TODO(auth): the Studio has no authentication yet. Replace this flag with real admin
// authentication (an authenticated user with an admin role for this tenant) before
// enabling it anywhere but dev and e2e.
async function studioTenant(): Promise<Tenant> {
  if (!studioEnabled()) notFound();
  return requestTenant();
}

function failure(error: unknown): ActionState {
  if (error instanceof StudioError) return { status: 'error', message: error.message };
  if (error instanceof PublishBlockedError) {
    const failures = error.report.contrast.filter((r) => !r.pass).length;
    return {
      status: 'error',
      message: `Publishing is blocked by the gate: ${error.report.errors.length} error(s) and ${failures} contrast failure(s). Fix them in the draft, then publish again.`,
    };
  }
  console.error('[studio] action failed', error);
  return { status: 'error', message: 'Something went wrong and nothing was changed. Try again.' };
}

/** Validates, runs `work` for the request's tenant and refreshes every page (the published system may have changed). */
async function run<T>(parsed: Parsed<T> | Promise<Parsed<T>>, work: (tenant: Tenant, value: T) => Promise<string>): Promise<ActionState> {
  const tenant = await studioTenant();
  const input = await parsed;
  if (!input.ok) return input.state;
  try {
    const message = await work(tenant, input.value);
    revalidatePath('/', 'layout');
    return { status: 'success', message };
  } catch (error) {
    return failure(error);
  }
}

export async function createTenantAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parseCreateTenant(form), async (tenant, fields) => {
    if (tenant.id !== DEFAULT_TENANT.id) throw new StudioError('Tenants are managed from the platform host.');
    const created = await studio.createTenant(fields);
    return `${created.name} is registered on ${created.host}. Open its Studio there to build its design system.`;
  });
}

export async function startFromTemplateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parseTemplate(form), async (tenant, { preset, brand }) => {
    await studio.startDraft(tenant, templateInput(preset, brand));
    return 'Draft created from the template.';
  });
}

export async function startFromSeedAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parseSeed(form), async (tenant, seed) => {
    await studio.startDraft(tenant, seedInput(seed));
    return 'Draft generated from your brand basics.';
  });
}

export async function importDtcgAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parseDtcgImport(form), async (tenant, { extends: base, source }) => {
    await studio.startDraft(tenant, importInput('dtcg', source, base));
    return 'DTCG tokens imported. Review the diagnostics and map any unmapped tokens.';
  });
}

export async function importShadcnAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parseShadcnImport(form), async (tenant, { extends: base, source }) => {
    await studio.startDraft(tenant, importInput('shadcn', source, base));
    return 'shadcn theme imported. Review the diagnostics below.';
  });
}

export async function saveMappingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parseMapping(form), async (tenant, choices) => {
    await studio.setMapping(tenant, choices);
    return 'Mapping saved.';
  });
}

/** No form fields: the values come from the compiler's fix plan for the stored draft. */
export async function applyAllFixesAction(): Promise<ActionState> {
  return run({ ok: true, value: null }, async (tenant) => {
    await studio.applyAllFixes(tenant);
    return 'All suggested fixes are pinned.';
  });
}

export async function applyFixAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parseFix(form), async (tenant, pair) => {
    await studio.applyFix(tenant, pair);
    return `Fix pinned for ${pair.fg} on ${pair.bg} (${pair.mode}).`;
  });
}

export async function uploadFontAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parseFontUpload(form), async (tenant, font) => {
    await studio.setFont(tenant, font);
    return `${font.name} is the draft's base font.`;
  });
}

export async function publishAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parsePublish(form), async (tenant, bump) => {
    const version = await studio.publish(tenant, bump);
    return `Published ${version}. ${tenant.host} now renders it.`;
  });
}

export async function rollbackAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(parseRollback(form), async (tenant, version) => {
    await studio.rollback(tenant, version);
    return `${version} is now current.`;
  });
}

export interface SeedPreview {
  system?: DesignSystem;
  errors: string[];
}

/** The seed wizard's live preview: compiles the brand basics without saving anything. */
export async function previewSeedAction(form: FormData): Promise<SeedPreview> {
  const tenant = await studioTenant();
  const parsed = parseSeed(form);
  if (!parsed.ok) return { errors: Object.values(parsed.state.fieldErrors ?? {}) };
  const { system, report } = await studio.preview(tenant, seedInput(parsed.value));
  return { ...(system ? { system } : {}), errors: report.errors.map((e) => `${e.token}: ${e.reason}`) };
}
