'use client';

/** Forms that work on the stored draft and the published versions. */
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input } from '@ds/react';
import { fontStacks } from '../../studio/options';
import {
  applyAllFixesAction,
  applyFixAction,
  createSystemAction,
  createTenantAction,
  publishAction,
  rollbackAction,
  saveMappingAction,
  uploadFontAction,
} from './actions';
import { SystemField } from './system-context';
import { CheckboxField, controlClass, Field, FormStatus, SelectField } from './ui';
import { useFormAction } from './use-form-action';

/** Focus targets (ids in page.tsx) for forms whose own controls disappear on success. */
const CONTRAST_RESULTS = 'contrast-results';
const VERSIONS_TABLE = 'versions-table';

const fontOptions = Object.entries(fontStacks).map(([value, { label }]) => ({ value, label }));

export function TenantForm() {
  const { state, pending, action, onSubmit, formRef, errors } = useFormAction(createTenantAction);
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Add a tenant">
      <div className="grid gap-m md:grid-cols-3">
        <Input label="Name" name="name" required error={errors.name} />
        <Input label="Id" name="id" required hint="Lowercase letters, digits and dashes." error={errors.id} />
        <Input label="Host" name="host" required hint="For example initech.localhost" error={errors.host} />
      </div>
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          Add tenant
        </Button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}

export interface MappingRow {
  path: string;
  /** The canonical name it is mapped to, or '' when unmapped. */
  mapped: string;
}

export interface CanonicalGroup {
  domain: string;
  names: string[];
}

export function MappingForm({ rows, groups, fieldPrefix }: { rows: MappingRow[]; groups: CanonicalGroup[]; fieldPrefix: string }) {
  const { state, pending, action, onSubmit, formRef } = useFormAction(saveMappingAction);
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Map source tokens">
      <SystemField />
      <table className="w-full text-300">
        <caption className="sr-only">Source tokens without a canonical slot</caption>
        <thead>
          <tr className="text-start text-200 text-foreground-2">
            <th scope="col" className="py-xs text-start font-semibold">
              Source token
            </th>
            <th scope="col" className="py-xs text-start font-semibold">
              Canonical token
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const error = state.fieldErrors?.[`${fieldPrefix}${row.path}`];
            const errorId = `mapping-error-${i}`;
            return (
            <tr key={row.path} className="border-t-thin border-stroke-2">
              <th scope="row" className="py-xs pe-m text-start font-monospace font-regular">
                {row.path}
              </th>
              <td className="flex flex-col gap-xxs py-xs">
                <select
                  name={`${fieldPrefix}${row.path}`}
                  defaultValue={row.mapped}
                  aria-label={`Canonical token for ${row.path}`}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  className={controlClass}
                  data-testid={`map-${row.path}`}
                >
                  <option value="">Leave unmapped</option>
                  {groups.map((g) => (
                    <optgroup key={g.domain} label={g.domain}>
                      {g.names.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {error ? (
                  <p id={errorId} className="text-200 text-danger-foreground">
                    {error}
                  </p>
                ) : null}
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          Save mapping
        </Button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}

export function FontForm() {
  const { state, pending, action, onSubmit, formRef, errors } = useFormAction(uploadFontAction);
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Upload a font">
      <SystemField />
      <div className="grid gap-m md:grid-cols-3">
        <Input label="Font name" name="name" required hint="Shown as ds-<tenant>-<name> in CSS." error={errors.name} />
        <Field label="Font file (.woff2, max 2 MB)" error={errors.file}>
          {(control) => <input {...control} type="file" name="file" accept=".woff2,font/woff2" className={controlClass} />}
        </Field>
        <SelectField label="Fallback while loading" name="fallback" options={fontOptions} error={errors.fallback} />
      </div>
      <CheckboxField
        name="attest"
        error={errors.attest}
        label="I confirm that we hold a licence that allows embedding this font on the web, including in third-party pages."
      />
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          Upload font
        </Button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}

export function ApplyAllFixesForm() {
  const { state, pending, action, onSubmit, formRef } = useFormAction(applyAllFixesAction, { focusOnSuccess: CONTRAST_RESULTS });
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-s">
      <SystemField />
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          Apply all fixes
        </Button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}

export function ApplyFixForm({ mode, fg, bg }: { mode: string; fg: string; bg: string }) {
  const { state, pending, action, onSubmit, formRef } = useFormAction(applyFixAction, { focusOnSuccess: CONTRAST_RESULTS });
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-xs">
      <SystemField />
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="fg" value={fg} />
      <input type="hidden" name="bg" value={bg} />
      <Button type="submit" size="small" disabled={pending} aria-label={`Apply the fix for ${fg} on ${bg} (${mode})`}>
        Apply
      </Button>
      <FormStatus state={state} />
    </form>
  );
}

export interface BumpOption {
  bump: string;
  label: string;
  version: string;
}

export function PublishForm({ bumps, blocked }: { bumps: BumpOption[]; blocked?: string }) {
  const { state, pending, action, onSubmit, formRef } = useFormAction(publishAction);
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Publish">
      <SystemField />
      <fieldset className="flex flex-col gap-xs">
        <legend className="text-300 font-semibold">Version</legend>
        {bumps.map((b, i) => (
          <label key={b.bump} className="flex items-center gap-s text-300">
            <input type="radio" name="bump" value={b.bump} defaultChecked={i === 0} className="accent-brand" />
            {b.label}: {b.version}
          </label>
        ))}
      </fieldset>
      {blocked ? (
        <p id="publish-blocked" className="rounded-control border-thin border-danger-border bg-danger-background px-m py-s text-300 text-danger-foreground">
          {blocked}
        </p>
      ) : null}
      <div>
        <Button
          type="submit"
          variant="primary"
          disabled={pending || Boolean(blocked)}
          aria-describedby={blocked ? 'publish-blocked' : undefined}
          data-testid="publish"
        >
          Publish
        </Button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}

export function RollbackForm({ version }: { version: string }) {
  const { state, pending, action, onSubmit, formRef } = useFormAction(rollbackAction, { focusOnSuccess: VERSIONS_TABLE });
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-xs">
      <SystemField />
      <input type="hidden" name="version" value={version} />
      <Button type="submit" size="small" disabled={pending} data-testid={`make-current-${version}`}>
        Make {version} current
      </Button>
      <FormStatus state={state} />
    </form>
  );
}

/** Starts another design system for the host tenant (`<tenant>--<name>`); on success the Studio opens on its draft. */
export function NewSystemForm({ tenantId }: { tenantId: string }) {
  const { state, pending, action, onSubmit, formRef, errors } = useFormAction(createSystemAction);
  const router = useRouter();
  useEffect(() => {
    if (state.status === 'success' && state.system) router.push(`/studio?system=${encodeURIComponent(state.system)}`);
  }, [state, router]);
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="New design system" data-testid="new-system-form">
      <div className="grid gap-m md:grid-cols-2">
        <Input label="Name" name="variant" required hint={`Lowercase letters, digits and single dashes. The id is ${tenantId}--<name>.`} error={errors.variant} data-testid="new-system-name" />
        <Input label="Label" name="label" required hint="Shown to people, e.g. High contrast." error={errors.label} data-testid="new-system-label" />
      </div>
      <div>
        <Button type="submit" variant="primary" disabled={pending} data-testid="new-system-submit">
          Create design system
        </Button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}
