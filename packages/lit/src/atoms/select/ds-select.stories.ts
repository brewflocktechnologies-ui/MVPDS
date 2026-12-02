import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import type { SelectOption } from './ds-select.ts';
import { props } from '../../../.storybook/props.ts';

interface Args {
  label: string;
  hint: string;
  error: string;
  placeholder: string;
  required: boolean;
  disabled: boolean;
  options: SelectOption[];
}

const topics: SelectOption[] = [
  { value: 'billing', label: 'Billing' },
  { value: 'sales', label: 'Sales' },
  { value: 'support', label: 'Technical support' },
  { value: 'legacy', label: 'Legacy plans', disabled: true },
];

const meta = {
  title: 'Atoms/Select',
  component: 'ds-select',
  args: {
    label: 'Topic',
    hint: 'We route you to the right team.',
    error: '',
    placeholder: 'Choose a topic',
    required: false,
    disabled: false,
    options: topics,
  },
  parameters: { actions: { handles: ['ds-input', 'ds-change'] } },
  render: (args) => html`<div class="story-stack"><ds-select ${props(args)}></ds-select></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};
export const WithoutPlaceholder: Story = { args: { placeholder: '' } };
export const Invalid: Story = { args: { required: true, error: 'Choose a topic.' } };
export const Disabled: Story = { args: { disabled: true } };
