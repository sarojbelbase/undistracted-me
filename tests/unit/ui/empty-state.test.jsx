import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EmptyState } from '../../../app/components/ui/EmptyState.jsx';

describe('EmptyState', () => {
  it('stacks icon, title, text and action as siblings by default', () => {
    const { container } = render(
      <EmptyState size="sm" icon={<i data-testid="icon" />} title="Nothing yet" text="Add one." action={<button type="button">Add</button>} />,
    );
    const root = container.firstChild;
    expect(root.className).toBe('um-empty um-empty--sm');
    expect(root.querySelector('.um-empty__body')).toBeNull();
    expect(root.children).toHaveLength(4);
  });

  it('puts the icon beside the words in a strip', () => {
    const { container } = render(
      <EmptyState row fill size="sm" icon={<i data-testid="icon" />} title="Couldn't load weather" action={<button type="button">Try again</button>} />,
    );
    const root = container.firstChild;
    expect(root.className).toContain('um-empty--row');
    expect(root.className).toContain('um-empty--fill');
    const body = root.querySelector('.um-empty__body');
    expect(body).not.toBeNull();
    // Icon sits outside the body, title and action inside it.
    expect(body.contains(screen.getByTestId('icon'))).toBe(false);
    expect(body.contains(screen.getByText("Couldn't load weather"))).toBe(true);
    expect(body.contains(screen.getByRole('button', { name: 'Try again' }))).toBe(true);
  });

  it('renders a strip without an icon too', () => {
    const { container } = render(<EmptyState row size="sm" title="Location needed" />);
    expect(container.querySelector('.um-empty__icon')).toBeNull();
    expect(container.querySelector('.um-empty__body')).not.toBeNull();
  });
});
