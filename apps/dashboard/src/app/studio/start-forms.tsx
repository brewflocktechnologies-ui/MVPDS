'use client';

/** The three ways to start a draft: a template, the brand-basics wizard, or an import. */
import { useEffect, useRef, useState, useTransition } from 'react';
import { Button, cn } from '@ds/react';
import { cornerOptions, densityOptions, fontStacks } from '../../studio/options';
import {
  importDtcgAction,
  importShadcnAction,
  previewSeedAction,
  startFromSeedAction,
  startFromTemplateAction,
  type SeedPreview,
} from './actions';
import { DesignSystemPreview } from './preview';
import { SystemField } from './system-context';
import { CheckboxField, controlClass, Field, FormStatus, SelectField } from './ui';
import { useFormAction } from './use-form-action';

export interface PresetOption {
  value: string;
  label: string;
}

/** The preset choice; with a single preset there is nothing to choose, so it is submitted as a hidden field. */
function PresetField({ label, name, options, error }: { label: string; name: string; options: PresetOption[]; error?: string }) {
  if (options.length === 1) return <input type="hidden" name={name} value={options[0].value} />;
  return <SelectField label={label} name={name} options={options} error={error} />;
}

/** Colours the colour pickers start from (the tenant's published brand), so no colour is hardcoded here. */
export interface ColorDefaults {
  primary: string;
  secondary: string;
  neutral: string;
}

const optionList = (options: Record<string, string>) => Object.entries(options).map(([value, label]) => ({ value, label }));
const fontOptions = Object.entries(fontStacks).map(([value, { label }]) => ({ value, label }));

function ColorField({ label, name, defaultValue, error, disabled }: { label: string; name: string; defaultValue: string; error?: string; disabled?: boolean }) {
  return (
    <Field label={label} error={error}>
      {(control) => (
        <input
          {...control}
          type="color"
          name={name}
          defaultValue={defaultValue}
          disabled={disabled}
          className="h-control w-24 cursor-pointer rounded-control border-thin border-stroke-1 bg-background-1 focus-visible:focus-ring disabled:cursor-not-allowed"
        />
      )}
    </Field>
  );
}

/** An optional colour: its picker is enabled (and submitted) only while its checkbox is on. */
function OptionalColorField({ label, toggleLabel, name, toggle, defaultValue, error }: { label: string; toggleLabel: string; name: string; toggle: string; defaultValue: string; error?: string }) {
  const [on, setOn] = useState(false);
  return (
    <div className="flex flex-col gap-xs">
      <CheckboxField label={toggleLabel} name={toggle} checked={on} onChange={(e) => setOn(e.currentTarget.checked)} />
      <ColorField label={label} name={name} defaultValue={defaultValue} error={error} disabled={!on} />
    </div>
  );
}

export function TemplateForm({ presets, colors }: { presets: PresetOption[]; colors: ColorDefaults }) {
  const { state, pending, action, onSubmit, formRef, errors } = useFormAction(startFromTemplateAction);
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Start from a template">
      <SystemField />
      <PresetField label="Template" name="preset" options={presets} error={errors.preset} />
      <OptionalColorField label="Brand colour" toggleLabel="Replace the brand colour" name="brand" toggle="overrideBrand" defaultValue={colors.primary} error={errors.brand} />
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          Use template
        </Button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}

/** Brand basics with a live preview: every change recompiles (debounced) without saving. */
export function SeedWizard({ colors }: { colors: ColorDefaults }) {
  const { state, pending, action, onSubmit, formRef: form, errors } = useFormAction(startFromSeedAction);
  const [preview, setPreview] = useState<SeedPreview>();
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);

  const refresh = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!form.current) return;
      const data = new FormData(form.current);
      const request = ++latest.current;
      startTransition(async () => {
        const next = await previewSeedAction(data);
        // Responses can arrive out of order: only the newest request updates the preview.
        if (request === latest.current) setPreview(next);
      });
    }, 250);
  };

  useEffect(() => {
    refresh();
    return () => clearTimeout(timer.current);
    // Once on mount: later refreshes come from the form's change events.
  }, []);

  return (
    <div className="flex flex-col gap-l">
      <form ref={form} action={action} onSubmit={onSubmit} onChange={refresh} className="flex flex-col gap-m" aria-label="Brand basics">
      <SystemField />
        <div className="flex flex-wrap gap-l">
          <ColorField label="Brand colour" name="primary" defaultValue={colors.primary} error={errors.primary} />
          <OptionalColorField label="Secondary colour" toggleLabel="Use a secondary colour" name="secondary" toggle="useSecondary" defaultValue={colors.secondary} error={errors.secondary} />
          <OptionalColorField label="Neutral colour" toggleLabel="Use a neutral colour" name="neutral" toggle="useNeutral" defaultValue={colors.neutral} error={errors.neutral} />
        </div>
        <div className="grid gap-m md:grid-cols-3">
          <SelectField label="Font family" name="font" options={fontOptions} error={errors.font} />
          <SelectField label="Corner style" name="corner" options={optionList(cornerOptions)} defaultValue="rounded" error={errors.corner} />
          <SelectField label="Density" name="density" options={optionList(densityOptions)} error={errors.density} />
        </div>
        <div>
          <Button type="submit" variant="primary" disabled={pending} data-testid="seed-submit">
            Use these basics
          </Button>
        </div>
        <FormStatus state={state} />
      </form>
      {/* Always in the tree, so problems that appear while typing are announced. */}
      <div role="status" className="text-300 text-danger-foreground" data-testid="seed-preview-status">
        {preview?.errors.length ? (
          <ul>
            {preview.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {preview?.system ? (
        <div data-testid="seed-preview">
          <DesignSystemPreview system={preview.system} label="Brand basics preview" />
        </div>
      ) : null}
    </div>
  );
}

function FileField({ label, name, error, multiple, hint }: { label: string; name: string; error?: string; multiple?: boolean; hint?: string }) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(control) => <input {...control} type="file" name={name} multiple={multiple} accept=".json,application/json" className={controlClass} />}
    </Field>
  );
}

export function DtcgImportForm({ presets }: { presets: PresetOption[] }) {
  const { state, pending, action, onSubmit, formRef, errors } = useFormAction(importDtcgAction);
  const [kind, setKind] = useState<'modes' | 'resolver'>('modes');
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Import DTCG tokens">
      <SystemField />
      <fieldset className="flex flex-col gap-xs">
        <legend className="text-300 font-semibold">Files</legend>
        {(['modes', 'resolver'] as const).map((value) => (
          <label key={value} className="flex items-center gap-s text-300">
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="accent-brand" />
            {value === 'modes' ? 'One file per mode (light and/or dark)' : 'A Resolver document and the files it references'}
          </label>
        ))}
      </fieldset>
      {kind === 'modes' ? (
        <div className="grid gap-m md:grid-cols-2">
          <FileField label="Light tokens (.json)" name="light" error={errors.light} />
          <FileField label="Dark tokens (.json)" name="dark" error={errors.dark} hint="Optional: dark is generated from light when missing." />
        </div>
      ) : (
        <div className="grid gap-m md:grid-cols-2">
          <FileField label="Resolver document (.json)" name="resolver" error={errors.resolver} />
          <FileField label="Referenced files (.json)" name="files" multiple error={errors.files} hint="Matched to $ref by file name." />
        </div>
      )}
      <PresetField label="Fill gaps from" name="extends" options={presets} error={errors.extends} />
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          Import tokens
        </Button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}

export function ShadcnImportForm({ presets }: { presets: PresetOption[] }) {
  const { state, pending, action, onSubmit, formRef, errors } = useFormAction(importShadcnAction);
  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-m" aria-label="Import a shadcn theme">
      <SystemField />
      <Field label="Theme CSS" error={errors.css} hint="Paste the :root and .dark blocks from your globals.css. It is parsed, never passed through.">
        {(control) => <textarea {...control} name="css" rows={10} spellCheck={false} className={cn(controlClass, 'py-s font-monospace')} />}
      </Field>
      <PresetField label="Fill gaps from" name="extends" options={presets} error={errors.extends} />
      <div>
        <Button type="submit" variant="primary" disabled={pending}>
          Import theme
        </Button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}
