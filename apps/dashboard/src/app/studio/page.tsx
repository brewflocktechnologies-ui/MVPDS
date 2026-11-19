import { Card } from '@ds/react';
import { canonicalTokens, colorModes, parseArtifacts, presetList, type ColorMode } from '@ds/tokens';
import type { CompileReport, Issue } from '@ds/token-compiler';
import { headers } from 'next/headers';
import type { Tenant } from '../../tenants';
import { presets } from '../../server/catalog';
import { resolvePublished, store, studio, tenantRegistry } from '../../server/design-systems';
import { isStudioAdminRequest, studioTenant } from '../../server/studio-access';
import { draftFontFaceCss, fontFamilyName } from '../../server/studio/fonts';
import { mappingChoices, sourcePaths } from '../../server/studio/inputs';
import type { StudioDraft } from '../../server/studio/repository';
import { MAPPING_FIELD_PREFIX } from '../../server/studio/validation';
import { nextVersion, publishBumps } from '../../server/studio/versions';
import { fontStacks } from '../../studio/options';
import { ApplyAllFixesForm, ApplyFixForm, FontForm, MappingForm, PublishForm, RollbackForm, TenantForm, type CanonicalGroup } from './draft-forms';
import { DesignSystemPreview } from './preview';
import { DtcgImportForm, SeedWizard, ShadcnImportForm, TemplateForm, type ColorDefaults } from './start-forms';
import { Swatch } from './ui';

const presetOptions = presetList.map((p) => ({ value: p.id, label: p.label }));
const flowLabels: Record<StudioDraft['flow'], string> = {
  template: 'Template',
  seed: 'Brand basics',
  dtcg: 'DTCG import',
  shadcn: 'shadcn theme import',
};
const modeLabels: Record<ColorMode, string> = { light: 'Light', dark: 'Dark' };

const canonicalGroups: CanonicalGroup[] = [...new Set(canonicalTokens.map((t) => t.domain))].map((domain) => ({
  domain,
  names: canonicalTokens.filter((t) => t.domain === domain).map((t) => t.name),
}));

/** The colour pickers start from the tenant's published brand (or the default preset's, if that cannot be read). */
async function colorDefaults(tenant: Tenant): Promise<ColorDefaults> {
  const { systemId, version } = await resolvePublished(tenant.systemId);
  const artifacts = await store.getVersion(systemId, version).catch(() => undefined);
  const light = artifacts ? parseArtifacts(artifacts).tokens.light : presets.find((p) => p.manifest.id === 'default')!.tokens.light;
  return { primary: light['color.brand.background'], secondary: light['color.brand.foreground'], neutral: light['color.foreground.2'] };
}

/** Where this host serves from (the embed snippet's CDN base): http for local hosts only. */
async function requestOrigin(): Promise<string> {
  const host = (await headers()).get('host') ?? '';
  return `${/^(?:localhost|[^:]+\.localhost|127\.0\.0\.1)(?::\d+)?$/.test(host) ? 'http' : 'https'}://${host}`;
}

function IssueList({ title, issues, tone }: { title: string; issues: Issue[]; tone: 'danger' | 'warning' }) {
  if (issues.length === 0) return null;
  return (
    <div className="flex flex-col gap-xs" data-testid={`diagnostics-${tone}`}>
      <h4 className="text-300 font-semibold">
        {title} ({issues.length})
      </h4>
      <ul className={tone === 'danger' ? 'flex flex-col gap-xxs text-300 text-danger-foreground' : 'flex flex-col gap-xxs text-300 text-warning-foreground'}>
        {issues.map((issue, i) => (
          <li key={i}>
            <span className="font-monospace">{issue.token}</span>
            {issue.mode ? ` (${issue.mode})` : ''}: {issue.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ContrastReport({ report }: { report: CompileReport }) {
  const suggestions = new Map(report.suggestions.map((s) => [`${s.mode}|${s.fg}|${s.bg}`, s]));
  return (
    // Focus returns here after a fix is applied (its row disappears).
    <div id="contrast-results" tabIndex={-1} className="flex flex-col gap-l focus:outline-hidden">
      {report.fix ? (
        <div className="flex flex-col gap-s">
          <p className="text-300">
            {report.fix.passed
              ? 'Applying every suggestion together passes the gate. The values are pinned to your draft, so regeneration keeps them.'
              : 'The joint fix plan does not pass on its own; apply it, then review the remaining pairs.'}
          </p>
          <ApplyAllFixesForm />
        </div>
      ) : null}
      {colorModes.map((mode) => {
        const results = report.contrast.filter((r) => r.mode === mode);
        const failing = results.filter((r) => !r.pass);
        return (
          <div key={mode} className="flex flex-col gap-s" data-testid={`contrast-${mode}`}>
            <h4 className="text-300 font-semibold">
              {modeLabels[mode]}: {results.length - failing.length} of {results.length} pairs pass
            </h4>
            {failing.length ? (
              <table className="w-full text-300">
                <caption className="sr-only">Failing contrast pairs in {mode} mode</caption>
                <thead>
                  <tr className="text-200 text-foreground-2">
                    <th scope="col" className="py-xs pe-m text-start font-semibold">
                      Pair
                    </th>
                    <th scope="col" className="py-xs pe-m text-start font-semibold">
                      Ratio
                    </th>
                    <th scope="col" className="py-xs pe-m text-start font-semibold">
                      Suggested fix
                    </th>
                    <th scope="col" className="py-xs text-start font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {failing.map((r) => {
                    const s = suggestions.get(`${mode}|${r.fg}|${r.bg}`);
                    return (
                      <tr key={`${r.fg}|${r.bg}`} className="border-t-thin border-stroke-2 align-top" data-testid="contrast-failure">
                        <th scope="row" className="py-xs pe-m text-start font-regular">
                          <span className="font-monospace">{r.fg}</span> on <span className="font-monospace">{r.bg}</span>
                        </th>
                        <td className="py-xs pe-m">
                          {r.ratio.toFixed(2)}:1 (needs {r.min}:1)
                        </td>
                        <td className="py-xs pe-m">
                          {s ? (
                            <span className="flex flex-col gap-xxs">
                              <span className="font-monospace">{s.token}</span>
                              <span className="flex flex-wrap items-center gap-xs">
                                <Swatch value={s.current} /> → <Swatch value={s.suggested} /> ({s.suggestedRatio.toFixed(2)}:1)
                              </span>
                            </span>
                          ) : (
                            'No suggestion'
                          )}
                        </td>
                        <td className="py-xs">{s ? <ApplyFixForm mode={mode} fg={r.fg} bg={r.bg} /> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function blockedMessage(report: CompileReport): string | undefined {
  if (report.passed) return undefined;
  const failures = report.contrast.filter((r) => !r.pass).length;
  return `Publishing is blocked: the draft has ${report.errors.length} error(s) and ${failures} failing contrast pair(s). Fix them above, then publish.`;
}

async function TenantsSection() {
  const tenants = await tenantRegistry.all();
  return (
    <Card headingLevel={2} title="Tenants" subtitle="Hosts and the design system each one renders. Tenants are data: add one here, then open its Studio on its host.">
      <div className="flex flex-col gap-l">
        <table className="w-full text-300" data-testid="tenant-list">
          <caption className="sr-only">Registered tenants</caption>
          <thead>
            <tr className="text-200 text-foreground-2">
              {['Name', 'Host', 'Id', 'Design system'].map((h) => (
                <th key={h} scope="col" className="py-xs pe-m text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tenants.map((t) => (
              <tr key={t.id} className="border-t-thin border-stroke-2">
                <th scope="row" className="py-xs pe-m text-start font-regular">
                  {t.name}
                </th>
                <td className="py-xs pe-m font-monospace">{t.host}</td>
                <td className="py-xs pe-m font-monospace">{t.id}</td>
                <td className="py-xs pe-m font-monospace">{t.systemId}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <TenantForm />
      </div>
    </Card>
  );
}

async function DraftSections({ tenant }: { tenant: Tenant }) {
  let compiled: Awaited<ReturnType<typeof studio.compileDraft>>;
  try {
    compiled = await studio.compileDraft(tenant);
  } catch (error) {
    // A draft that no longer compiles (or a store that cannot be read) must not take the Studio down.
    console.error(`[studio] cannot compile the draft of "${tenant.id}"`, error);
    return (
      <Card headingLevel={2} title="Draft">
        <p className="text-300 text-danger-foreground" data-testid="draft-broken">
          The draft could not be compiled. Start a new draft above; your published versions are not affected.
        </p>
      </Card>
    );
  }
  if (!compiled) {
    return (
      <Card headingLevel={2} title="Draft">
        <p className="text-300 text-foreground-2" data-testid="no-draft">
          No draft yet. Start one above.
        </p>
      </Card>
    );
  }
  const { draft, result } = compiled;
  const { report, system } = result;
  const mappingRows = sourcePaths(draft.source).other;
  const choices = mappingChoices(draft.mapping);
  const existing = await store.listVersions(tenant.id);
  const bumps = publishBumps.map((bump) => ({
    bump,
    label: bump === 'minor' ? 'Minor (default)' : 'Major',
    version: nextVersion(existing, bump),
  }));

  return (
    <>
      <Card
        headingLevel={2}
        title="Draft"
        subtitle={`${flowLabels[draft.flow]}${draft.extends ? `, gaps filled from ${presetList.find((p) => p.id === draft.extends)?.label ?? draft.extends}` : ''}. Saved ${new Date(draft.updatedAt).toUTCString()}.`}
        data-testid="draft"
      >
        <div className="flex flex-col gap-m">
          <p className="text-300" data-testid="gate-status">
            {report.passed ? 'The draft passes the publish gate.' : 'The draft does not pass the publish gate yet.'}
          </p>
          <IssueList title="Errors" issues={report.errors} tone="danger" />
          <IssueList title="Warnings" issues={report.warnings} tone="warning" />
          {report.unmapped.length ? (
            <p className="text-300 text-foreground-2">{report.unmapped.length} source token(s) are not mapped to a canonical slot.</p>
          ) : null}
        </div>
      </Card>

      {mappingRows.length ? (
        <Card headingLevel={2} title="Mapping" subtitle="Choose a canonical slot for source tokens whose names are not canonical. Tokens left unmapped are ignored.">
          <MappingForm rows={mappingRows.map((path) => ({ path, mapped: choices[path] ?? '' }))} groups={canonicalGroups} fieldPrefix={MAPPING_FIELD_PREFIX} />
        </Card>
      ) : null}

      {draft.font ? <style>{draftFontFaceCss(tenant.id, draft.font)}</style> : null}
      {system ? (
        <>
          <Card headingLevel={2} title="Contrast" subtitle="WCAG AA for every pair the components render, per mode." data-testid="contrast-report">
            <ContrastReport report={report} />
          </Card>
          <Card headingLevel={2} title="Preview" subtitle="React and Lit components rendered with the draft's tokens, scoped to this preview.">
            <div data-testid="draft-preview">
              <DesignSystemPreview system={system} label="Draft preview" />
            </div>
          </Card>
        </>
      ) : null}

      <Card headingLevel={2} title="Font" subtitle="Upload a web font for the base font family. Only .woff2 files you are licensed to embed.">
        <div className="flex flex-col gap-m">
          {draft.font ? (
            <p className="text-300" data-testid="draft-font">
              Current: {draft.font.name}, CSS family <span className="font-monospace">{fontFamilyName(tenant.id, draft.font.name)}</span>, falling back to{' '}
              {fontStacks[draft.font.fallback].label}.
            </p>
          ) : null}
          <FontForm />
        </div>
      </Card>

      <Card headingLevel={2} title="Publish" subtitle={`Publishing makes the draft the design system of ${tenant.host}.`}>
        <PublishForm bumps={bumps} blocked={blockedMessage(report)} />
      </Card>
    </>
  );
}

async function VersionsSection({ tenant }: { tenant: Tenant }) {
  const versions = await studio.versions(tenant);
  return (
    <Card headingLevel={2} title="Versions" subtitle="Published versions are immutable. Making an older one current is a rollback.">
      {versions.length ? (
        // Focus returns here after a rollback (the row that was clicked changes).
        <table id="versions-table" tabIndex={-1} className="w-full text-300 focus:outline-hidden" data-testid="versions">
          <caption className="sr-only">Published versions of {tenant.id}</caption>
          <thead>
            <tr className="text-200 text-foreground-2">
              {['Version', 'Published', 'Canonical', 'Status'].map((h) => (
                <th key={h} scope="col" className="py-xs pe-m text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {versions.map((v) => (
              <tr key={v.version} className="border-t-thin border-stroke-2" data-testid={`version-${v.version}`}>
                <th scope="row" className="py-xs pe-m text-start font-monospace font-regular">
                  {v.version}
                </th>
                <td className="py-xs pe-m">{v.record ? `${new Date(v.record.publishedAt).toUTCString()}${v.record.reason === 'recompile' ? ' (recompile)' : ''}` : 'Not from the Studio'}</td>
                <td className="py-xs pe-m">{v.record?.canonicalVersion ?? ''}</td>
                <td className="py-xs">{v.current ? <span className="font-semibold text-success-foreground">Current</span> : <RollbackForm version={v.version} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-300 text-foreground-2">Nothing published from the Studio yet.</p>
      )}
    </Card>
  );
}

function EmbedSection({ tenant, origin }: { tenant: Tenant; origin: string }) {
  const own = tenant.systemId === tenant.id;
  return (
    <Card headingLevel={2} title="Embed" subtitle="Add the chat widget to your site with this snippet.">
      <div className="flex flex-col gap-s">
        <pre className="overflow-x-auto rounded-control border-thin border-stroke-2 bg-background-2 p-s font-monospace text-200" data-testid="embed-snippet">
          <code>{`<script src="${origin}/embed/v1/loader.js" data-system="${tenant.systemId}" async></script>`}</code>
        </pre>
        <p className="text-300 text-foreground-2">
          {own
            ? `data-system="${tenant.id}" is this tenant's own design system id. It never changes: publishing and rollbacks change what it renders, not the id.`
            : `Until the first publish, ${tenant.host} renders the built-in ${tenant.systemId}. Publishing switches it, once, to its own id "${tenant.id}", which then never changes: update the snippet after the first publish.`}
        </p>
      </div>
    </Card>
  );
}

export default async function StudioPage() {
  // The layout checks too, but a page must never rely on its layout for access control.
  const tenant = await studioTenant();
  const [colors, admin, origin] = await Promise.all([colorDefaults(tenant), isStudioAdminRequest(), requestOrigin()]);

  return (
    <>
      {/* Lit components for the previews: an esbuild bundle (scripts/build-lit.mjs), defined in the browser only. */}
      <script type="module" src="/vendor/ds-lit.js" async />
      <div className="flex flex-col gap-xs">
        <h1 className="text-700 leading-600">Design System Studio</h1>
        <p className="text-400 text-foreground-2">
          {tenant.name} on <span className="font-monospace">{tenant.host}</span>, rendering <span className="font-monospace">{tenant.systemId}</span>.
        </p>
      </div>

      {admin ? <TenantsSection /> : null}

      <Card headingLevel={2} title="Start a draft" subtitle="Each start replaces the current draft's source; an uploaded font is kept.">
        <div className="flex flex-col gap-xl">
          <section aria-labelledby="start-template" className="flex flex-col gap-m">
            <h3 id="start-template">From a template</h3>
            <TemplateForm presets={presetOptions} colors={colors} />
          </section>
          <section aria-labelledby="start-seed" className="flex flex-col gap-m border-t-thin border-stroke-2 pt-l">
            <h3 id="start-seed">From brand basics</h3>
            <SeedWizard colors={colors} />
          </section>
          <section aria-labelledby="start-dtcg" className="flex flex-col gap-m border-t-thin border-stroke-2 pt-l">
            <h3 id="start-dtcg">Import DTCG tokens (Figma, Tokens Studio)</h3>
            <DtcgImportForm presets={presetOptions} />
          </section>
          <section aria-labelledby="start-shadcn" className="flex flex-col gap-m border-t-thin border-stroke-2 pt-l">
            <h3 id="start-shadcn">Import a shadcn theme</h3>
            <ShadcnImportForm presets={presetOptions} />
          </section>
        </div>
      </Card>

      <DraftSections tenant={tenant} />
      <VersionsSection tenant={tenant} />
      <EmbedSection tenant={tenant} origin={origin} />
    </>
  );
}
