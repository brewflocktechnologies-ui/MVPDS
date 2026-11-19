'use client';

import { startTransition, useActionState, type FormEvent } from 'react';
import type { ActionState } from '../../server/studio/validation';
import { idleState } from './ui';

/**
 * A Server Action bound to a form's submit. Unlike `<form action>`, React does not
 * reset the form afterwards, so a rejected submission keeps what the user entered
 * (files included) next to the field errors.
 */
export function useFormAction(action: (state: ActionState, form: FormData) => Promise<ActionState>) {
  const [state, dispatch, pending] = useActionState(action, idleState);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => dispatch(form));
  };
  return { state, pending, onSubmit, errors: state.fieldErrors ?? {} };
}
