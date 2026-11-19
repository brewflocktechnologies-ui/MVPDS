import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Card } from './Card';

describe('Card', () => {
  it('renders children in a ds-card with normal padding by default', () => {
    const { container } = render(<Card>Body text</Card>);
    const card = container.firstElementChild!;
    expect(card).toHaveClass('ds-card', 'ds-card--padding-normal');
    expect(screen.getByText('Body text')).toHaveClass('ds-card__body');
    expect(container.querySelector('.ds-card__header')).toBeNull();
    expect(container.querySelector('.ds-card__footer')).toBeNull();
  });

  it('renders the title as an h3 with subtitle, actions and footer', () => {
    const { container } = render(
      <Card title="Revenue" subtitle="Last 30 days" actions={<button>Export</button>} footer={<span>Updated now</span>}>
        Chart
      </Card>,
    );
    const heading = screen.getByRole('heading', { level: 3, name: 'Revenue' });
    expect(heading).toHaveClass('ds-card__title');
    expect(screen.getByText('Last 30 days')).toHaveClass('ds-card__subtitle');
    expect(screen.getByRole('button', { name: 'Export' }).parentElement).toHaveClass('ds-card__actions');
    expect(container.querySelector('.ds-card__header .ds-card__actions')).not.toBeNull();
    expect(screen.getByText('Updated now').parentElement).toHaveClass('ds-card__footer');
  });

  it('supports padding="none" and passes through native props', () => {
    const { container } = render(
      <Card padding="none" id="c1" data-testid="card" className="mine" aria-label="Stats">
        x
      </Card>,
    );
    const card = container.firstElementChild!;
    expect(card).toHaveClass('ds-card--padding-none', 'mine');
    expect(card).toHaveAttribute('id', 'c1');
    expect(card).toHaveAttribute('aria-label', 'Stats');
    expect(screen.getByTestId('card')).toBe(card);
  });

  it('does not leak title as a native attribute', () => {
    const { container } = render(<Card title="Hello">x</Card>);
    expect(container.firstElementChild).not.toHaveAttribute('title');
  });
});
