import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from './input.tsx';

const meta = {
  title: 'Components/Input',
  component: Input,
  args: { label: 'Full name', placeholder: 'Ada Lovelace' },
  decorators: [(Story) => <div style={{ maxWidth: 'calc(var(--ds-spacing-xxxl) * 11)' }}>{Story()}</div>],
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithHint: Story = {
  args: { label: 'Workspace URL', placeholder: 'acme', hint: 'Lowercase letters, numbers and dashes only.' },
};

export const WithError: Story = {
  args: {
    label: 'Email',
    type: 'email',
    defaultValue: 'ada@',
    hint: 'We never share your email.',
    error: 'Enter a valid email address.',
  },
};

export const Required: Story = {
  args: { label: 'Company', required: true, hint: 'Shown on invoices.' },
};

export const Disabled: Story = {
  args: { label: 'Plan', defaultValue: 'Enterprise', disabled: true, hint: 'Contact sales to change plan.' },
};
