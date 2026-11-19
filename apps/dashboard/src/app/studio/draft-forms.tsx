'use client';

/** Forms that work on the stored draft and the published versions. */
import { Button, Input } from '@ds/react';
import { fontStacks } from '../../studio/options';
import {
  applyAllFixesAction,
  applyFixAction,
  createTenantAction,
  publishAction,
  rollbackAction,
  saveMappingAction,
  uploadFontAction,
} from './actions';
import { CheckboxField, controlClass, Field, FormStatus, SelectField } from './ui';
import { useFormAction } from './use-form-action';

const fontOptions = Object.entries(fontStacks).map(([value, { label }]) => ({ value, label }));

export function TenantForm() {
  const { state, pending, onSubmit, errors } = useFormAction(createTenantAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Add a tenant">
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
  const { state, pending, onSubmit } = useFormAction(saveMappingAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Map source tokens">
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
          {rows.map((row) => (
            <tr key={row.path} className="border-t-thin border-stroke-2">
              <th scope="row" className="py-xs pe-m text-start font-monospace font-regular">
                {row.path}
              </th>
              <td className="py-xs">
                <select
                  name={`${fieldPrefix}${row.path}`}
                  defaultValue={row.mapped}
                  aria-label={`Canonical token for ${row.path}`}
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
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {state.fieldErrors ? (
        <ul className="text-300 text-danger-foreground">
          {Object.entries(state.fieldErrors).map(([field, error]) => (
            <li key={field}>{error}</li>
          ))}
        </ul>
      ) : null}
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
  const { state, pending, onSubmit, errors } = useFormAction(uploadFontAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Upload a font">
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
  const { state, pending, onSubmit } = useFormAction(applyAllFixesAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-s">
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
  const { state, pending, onSubmit } = useFormAction(applyFixAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-xs">
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="fg" value={fg} />
      <input type="hidden" name="bg" value={bg} />
      <Button type="submit" size="small" disabled={pending} aria-label={`Apply the fix for ${fg} on ${bg} (${mode})`}>
        Apply
      </Button>
      {state.status === 'error' ? <FormStatus state={state} /> : null}
    </form>
  );
}

export interface BumpOption {
  bump: string;
  label: string;
  version: string;
}

export function PublishForm({ bumps, blocked }: { bumps: BumpOption[]; blocked?: string }) {
  const { state, pending, onSubmit } = useFormAction(publishAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Publish">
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
        <p id="publish-blocked" role="alert" className="rounded-control border-thin border-danger-border bg-danger-background px-m py-s text-300 text-danger-foreground">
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
  const { state, pending, onSubmit } = useFormAction(rollbackAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-xs">
      <input type="hidden" name="version" value={version} />
      <Button type="submit" size="small" disabled={pending} data-testid={`make-current-${version}`}>
        Make {version} current
      </Button>
      {state.status === 'error' ? <FormStatus state={state} /> : null}
    </form>
  );
}
