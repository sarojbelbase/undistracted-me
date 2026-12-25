/** The Look Away screen coming in through fog. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { LookAway } from '../../../app/components/LookAway/index.jsx';
import { BREAK_FOG_MS } from '../../../app/constants/notch';

const tick = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const fog = () => document.querySelector('.la-fog');

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('LookAway arriving', () => {
  it('has no fog when it is not asked to arrive', () => {
    render(<LookAway onDismiss={vi.fn()} />);
    expect(fog()).toBeNull();
  });

  it('comes in through fog, which is gone once it has formed', () => {
    render(<LookAway onDismiss={vi.fn()} arriveIn={BREAK_FOG_MS} />);
    expect(fog()).not.toBeNull();
    expect(fog()).toHaveAttribute('aria-hidden', 'true');
    tick(BREAK_FOG_MS);
    expect(fog()).toBeNull();
  });

  it('starts counting only once it has formed', () => {
    render(<LookAway onDismiss={vi.fn()} arriveIn={BREAK_FOG_MS} />);
    tick(BREAK_FOG_MS - 100);
    expect(screen.getByText('01:00')).toBeInTheDocument();
    tick(100);
    tick(1000);
    expect(screen.getByText('00:59')).toBeInTheDocument();
  });

  it('takes focus only once it has formed', () => {
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    render(<LookAway onDismiss={vi.fn()} arriveIn={BREAK_FOG_MS} />);
    expect(document.activeElement).toBe(field);
    tick(BREAK_FOG_MS);
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
    field.remove();
  });

  it('can be left with Escape while the fog is still in', () => {
    const onDismiss = vi.fn();
    render(<LookAway onDismiss={onDismiss} arriveIn={BREAK_FOG_MS} />);
    tick(1000);
    fireEvent.keyDown(window, { key: 'Escape' });
    tick(500);
    expect(onDismiss).toHaveBeenCalledWith('skipped');
  });

  it('leaves every button its keyboard focus ring', () => {
    render(<LookAway onDismiss={vi.fn()} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThanOrEqual(5);
    buttons.forEach((b) => expect(b.style.outline).toBe(''));
  });

  it('lets clicks through to the page until it has formed', () => {
    render(<LookAway onDismiss={vi.fn()} arriveIn={BREAK_FOG_MS} />);
    expect(screen.getByRole('dialog').style.pointerEvents).toBe('none');
    tick(BREAK_FOG_MS);
    expect(screen.getByRole('dialog').style.pointerEvents).toBe('auto');
  });
});
