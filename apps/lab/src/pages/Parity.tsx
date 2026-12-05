import { useState, type ReactNode } from 'react';
import { Button, Card, Input } from '@ds/react';
// Registers the @ds/lit tags. Only this page uses them, and App.tsx loads it lazily, so other pages never download Lit.
import '@ds/lit/define';
import {
  buttonSpecimens,
  cardSpecimen,
  directions,
  inputSpecimens,
  parityTestId,
  runtimes,
  type ButtonSpecimen,
  type Direction,
  type Runtime,
} from '../parity/specimen';

/**
 * AT-13 runtime parity: the contract specimen rendered by `@ds/react` and by
 * `@ds/lit` side by side, under the lab's current design system and mode. The
 * Lit tags are registered by the import above; React 19 sets their properties.
 */
export function ParityPage() {
  const [dir, setDir] = useState<Direction>('ltr');

  return (
    <div className="page" data-testid="page-parity">
      <div className="page__header">
        <div>
          <h1 className="page__title">Runtime parity</h1>
          <p className="page__subtitle">The component contract in React and Lit, styled by the same tokens.</p>
        </div>
        <fieldset className="segmented" aria-label="Text direction">
          <span className="segmented__label">Direction</span>
          {directions.map((d) => (
            <Button
              key={d.id}
              size="small"
              variant={d.id === dir ? 'primary' : 'subtle'}
              aria-pressed={d.id === dir}
              data-testid={`dir-option-${d.id}`}
              onClick={() => setDir(d.id)}
            >
              {d.label}
            </Button>
          ))}
        </fieldset>
      </div>

      <div className="parity-grid">
        {runtimes.map((runtime) => (
          <section
            key={runtime.id}
            className="parity-runtime"
            dir={dir}
            aria-labelledby={`parity-${runtime.id}-heading`}
            data-testid={`parity-${runtime.id}`}
          >
            <h2 id={`parity-${runtime.id}-heading`} className="parity-runtime__title">
              {runtime.label}{' '}
              <code className="code" dir="ltr">
                {runtime.packageName}
              </code>
            </h2>
            {runtime.id === 'react' ? <ReactSpecimen /> : <LitSpecimen />}
          </section>
        ))}
      </div>
    </div>
  );
}

/** Layout shared by both runtimes, so only the components differ. */
function SpecimenLayout({ buttons, inputs, card }: Readonly<{ buttons: ReactNode; inputs: ReactNode; card: ReactNode }>) {
  return (
    <>
      <div className="parity-buttons">{buttons}</div>
      <div className="parity-inputs">{inputs}</div>
      {card}
    </>
  );
}

const testId = (runtime: Runtime, id: string) => ({ 'data-testid': parityTestId(runtime, id) });

function ReactButton({ specimen }: Readonly<{ specimen: ButtonSpecimen }>) {
  return (
    <Button variant={specimen.variant} size={specimen.size} disabled={specimen.disabled} {...testId('react', specimen.id)}>
      {specimen.label}
    </Button>
  );
}

function ReactSpecimen() {
  return (
    <SpecimenLayout
      buttons={buttonSpecimens.map((s) => <ReactButton key={s.id} specimen={s} />)}
      inputs={inputSpecimens.map(({ id, value, ...props }) => (
        <Input key={id} defaultValue={value} {...props} {...testId('react', id)} />
      ))}
      card={
        <Card
          title={cardSpecimen.title}
          subtitle={cardSpecimen.subtitle}
          actions={<ReactButton specimen={cardSpecimen.action} />}
          footer={cardSpecimen.footer.map((s) => <ReactButton key={s.id} specimen={s} />)}
          {...testId('react', cardSpecimen.id)}
        >
          <p>{cardSpecimen.body}</p>
        </Card>
      }
    />
  );
}

function LitButton({ specimen, slot }: Readonly<{ specimen: ButtonSpecimen; slot?: string }>) {
  return (
    <ds-button
      variant={specimen.variant}
      size={specimen.size}
      disabled={specimen.disabled}
      slot={slot}
      {...testId('lit', specimen.id)}
    >
      {specimen.label}
    </ds-button>
  );
}

function LitSpecimen() {
  return (
    <SpecimenLayout
      buttons={buttonSpecimens.map((s) => <LitButton key={s.id} specimen={s} />)}
      inputs={inputSpecimens.map(({ id, ...props }) => <ds-input key={id} {...props} {...testId('lit', id)} />)}
      card={
        <ds-card heading={cardSpecimen.title} subheading={cardSpecimen.subtitle} {...testId('lit', cardSpecimen.id)}>
          <LitButton specimen={cardSpecimen.action} slot="actions" />
          <p>{cardSpecimen.body}</p>
          {cardSpecimen.footer.map((s) => (
            <LitButton key={s.id} specimen={s} slot="footer" />
          ))}
        </ds-card>
      }
    />
  );
}
