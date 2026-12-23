import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let hidden = false;
const setHidden = (value) => {
  hidden = value;
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('shared clock', () => {
  let onClockTick;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T10:00:00.400Z'));
    hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    vi.resetModules();
    ({ onClockTick } = await import('../../../app/utilities/sharedClock'));
  });

  afterEach(() => {
    vi.useRealTimers();
    delete document.hidden;
  });

  it('calls at once and then just after each whole second', () => {
    const at = [];
    const off = onClockTick(() => at.push(Date.now() % 1000));
    vi.advanceTimersByTime(3000);
    off();
    expect(at).toEqual([400, 5, 5, 5]);
  });

  it('stops in a hidden page and redraws as soon as it is shown again', () => {
    const draw = vi.fn();
    const off = onClockTick(draw);
    setHidden(true);
    draw.mockClear();
    vi.advanceTimersByTime(60_000);
    expect(draw).not.toHaveBeenCalled();
    setHidden(false);
    expect(draw).toHaveBeenCalledTimes(1);
    off();
  });

  it('keeps background work running in a hidden page', () => {
    const draw = vi.fn();
    const finish = vi.fn();
    const offDraw = onClockTick(draw);
    const offFinish = onClockTick(finish, { background: true });
    setHidden(true);
    draw.mockClear();
    finish.mockClear();
    vi.advanceTimersByTime(3000);
    expect(finish).toHaveBeenCalledTimes(3);
    expect(draw).not.toHaveBeenCalled();
    offDraw();
    offFinish();
  });

  it('leaves no timer behind once nobody is listening', () => {
    const off = onClockTick(() => {});
    off();
    expect(vi.getTimerCount()).toBe(0);
  });
});
