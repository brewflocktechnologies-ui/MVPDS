import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';

interface Args {
  heading: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
}

const meta = {
  title: 'Molecules/Confirm dialog',
  component: 'ds-confirm-dialog',
  args: { heading: 'End chat', message: 'Are you sure you want to end this chat?', confirmLabel: 'End chat', cancelLabel: 'Cancel' },
  parameters: { actions: { handles: ['ds-confirm', 'ds-cancel'] } },
  decorators: [withActions],
  render: ({ heading, message, confirmLabel, cancelLabel }) => html`<ds-button
      variant="primary"
      @click=${(e: Event) => {
        const dialog = (e.currentTarget as HTMLElement).nextElementSibling as HTMLElement & { open: boolean };
        dialog.open = true;
      }}
      >Open the dialog</ds-button
    >
    <ds-confirm-dialog heading=${heading} message=${message} confirm-label=${confirmLabel} cancel-label=${cancelLabel}></ds-confirm-dialog>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

/** Focus starts on Cancel; Escape cancels. The backdrop is the scrim token at its opacity token. */
export const Default: Story = {};
