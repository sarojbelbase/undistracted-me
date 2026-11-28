/**
 * Tests for app/components/ui/HoldButton.jsx (P2-07).
 *
 * The hold interaction is driven here with keyboard events (Enter/Space/Escape
 * and blur) rather than pointer events: jsdom has no PointerEvent
 * implementation, so `fireEvent.pointerDown` would not carry the `button`
 * property the component checks, making a pointer-driven test meaningless.
 * Keyboard and pointer both route through the same `start`/`abort`/`finish`
 * paths, so the keyboard tests fully cover the hold contract.
 *
 * Timing uses `vi.useFakeTimers()` (which also fakes `Date.now`, the source of
 * the component's elapsed-time measurement) plus `vi.advanceTimersByTime`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { HoldButton } from '../../../app/components/ui/HoldButton';

// Hold duration under test: short enough to advance quickly, and the component
// accepts `holdMs` so the threshold logic is exercised without waiting 3s.
const HOLD_MS = 300;

const renderButton = (onComplete = () => {}) =>
  render(
    <HoldButton onComplete={onComplete} holdMs={HOLD_MS} label="Hold to switch">
      Hold
    </HoldButton>,
  );

const button = () => screen.getByRole('button', { name: 'Hold to switch' });

describe('HoldButton', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('renders a button with an accessible name and a polite progressbar', () => {
    renderButton();
    expect(button()).toBeInTheDocument();
    const bar = screen.getByRole('progressbar');
    expect(bar).toBeInTheDocument();
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
  });

  it('does not fire onComplete when the hold is released early', () => {
    const onComplete = vi.fn();
    renderButton(onComplete);

    fireEvent.keyDown(button(), { key: 'Enter' });
    act(() => {
      vi.advanceTimersByTime(HOLD_MS - 50);
    });
    expect(onComplete).not.toHaveBeenCalled();

    // Release before the threshold: the hold aborts and never completes.
    fireEvent.keyUp(button(), { key: 'Enter' });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('fires onComplete exactly once after a successful full hold', () => {
    const onComplete = vi.fn();
    renderButton(onComplete);

    fireEvent.keyDown(button(), { key: 'Enter' });
    // Advance past the threshold (plus a tick margin for the 16ms interval).
    act(() => {
      vi.advanceTimersByTime(HOLD_MS + 50);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);

    // A release after completion must not re-fire (completedRef guard).
    fireEvent.keyUp(button(), { key: 'Enter' });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('aborts on Escape during a hold', () => {
    const onComplete = vi.fn();
    renderButton(onComplete);

    fireEvent.keyDown(button(), { key: 'Enter' });
    act(() => {
      vi.advanceTimersByTime(HOLD_MS - 100);
    });
    fireEvent.keyDown(button(), { key: 'Escape' });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('aborts on blur during a hold', () => {
    const onComplete = vi.fn();
    renderButton(onComplete);

    fireEvent.keyDown(button(), { key: 'Enter' });
    act(() => {
      vi.advanceTimersByTime(HOLD_MS - 100);
    });
    fireEvent.blur(button());
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('restarts a fresh hold after an abort (no stuck state)', () => {
    const onComplete = vi.fn();
    renderButton(onComplete);

    fireEvent.keyDown(button(), { key: 'Enter' });
    act(() => {
      vi.advanceTimersByTime(HOLD_MS - 100);
    });
    fireEvent.keyUp(button(), { key: 'Enter' }); // abort
    expect(onComplete).not.toHaveBeenCalled();

    // A second, complete hold from scratch still fires once.
    fireEvent.keyDown(button(), { key: 'Enter' });
    act(() => {
      vi.advanceTimersByTime(HOLD_MS + 50);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
