import { describe, it, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import React, { Suspense, useState } from 'react';
import { lazyPanel, preloadAll } from '../../../app/widgets/lazyPanel';

const Hello = ({ name }) => <p>Hello {name}</p>;

describe('lazyPanel', () => {
  it('does not import anything until preload or render', () => {
    const importFn = vi.fn(() => Promise.resolve({ Hello }));
    lazyPanel(importFn, 'Hello');
    expect(importFn).not.toHaveBeenCalled();
  });

  it('renders the named export inside Suspense', async () => {
    const importFn = vi.fn(() => Promise.resolve({ Hello }));
    const Panel = lazyPanel(importFn, 'Hello');
    render(
      <Suspense fallback={<span>loading</span>}>
        <Panel.Component name="Ana" />
      </Suspense>,
    );
    expect(await screen.findByText('Hello Ana')).toBeInTheDocument();
    expect(importFn).toHaveBeenCalledTimes(1);
  });

  it('uses the default export when no name is given', async () => {
    const Panel = lazyPanel(() => Promise.resolve({ default: Hello }));
    render(
      <Suspense fallback={null}>
        <Panel.Component name="Bo" />
      </Suspense>,
    );
    expect(await screen.findByText('Hello Bo')).toBeInTheDocument();
  });

  it('memoizes the import across preloads and renders', async () => {
    const importFn = vi.fn(() => Promise.resolve({ Hello }));
    const Panel = lazyPanel(importFn, 'Hello');
    const a = Panel.preload();
    const b = Panel.preload();
    expect(a).toBe(b);
    await a;
    render(
      <Suspense fallback={null}>
        <Panel.Component name="Cy" />
      </Suspense>,
    );
    expect(await screen.findByText('Hello Cy')).toBeInTheDocument();
    expect(importFn).toHaveBeenCalledTimes(1);
  });

  it('renders synchronously on a new mount once preloaded', async () => {
    const Panel = lazyPanel(() => Promise.resolve({ Hello }), 'Hello');
    await Panel.preload();
    render(
      <Suspense fallback={<span>loading</span>}>
        <Panel.Component name="Di" />
      </Suspense>,
    );
    expect(screen.getByText('Hello Di')).toBeInTheDocument();
    expect(screen.queryByText('loading')).not.toBeInTheDocument();
  });

  it('keeps panel state when the parent re-renders after the import resolves', async () => {
    const Counter = () => {
      const [n, setN] = useState(0);
      return <button onClick={() => setN((v) => v + 1)}>count {n}</button>;
    };
    const Panel = lazyPanel(() => Promise.resolve({ Counter }), 'Counter');
    let bump;
    const Parent = () => {
      const [, setTick] = useState(0);
      bump = () => setTick((t) => t + 1);
      return (
        <Suspense fallback={null}>
          <Panel.Component />
        </Suspense>
      );
    };
    render(<Parent />);
    const btn = await screen.findByText('count 0');
    act(() => btn.click());
    expect(screen.getByText('count 1')).toBeInTheDocument();
    act(() => bump());
    expect(screen.getByText('count 1')).toBeInTheDocument();
  });

  it('forgets a failed import so a later preload retries', async () => {
    const importFn = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ Hello });
    const Panel = lazyPanel(importFn, 'Hello');
    await expect(Panel.preload()).rejects.toThrow('offline');
    await expect(Panel.preload()).resolves.toEqual({ Hello });
    expect(importFn).toHaveBeenCalledTimes(2);
  });

  it('preload never leaves an unhandled rejection', async () => {
    const onUnhandled = vi.fn();
    process.on('unhandledRejection', onUnhandled);
    const Panel = lazyPanel(() => Promise.reject(new Error('nope')), 'Hello');
    Panel.preload();
    await new Promise((r) => setTimeout(r, 0));
    process.off('unhandledRejection', onUnhandled);
    expect(onUnhandled).not.toHaveBeenCalled();
  });

  it('rejects when the named export is missing', async () => {
    const Panel = lazyPanel(() => Promise.resolve({ Other: Hello }), 'Hello');
    await expect(Panel.preload()).rejects.toThrow('no export "Hello"');
  });
});

describe('preloadAll', () => {
  it('calls every panel preload and skips empty entries', () => {
    const a = { preload: vi.fn() };
    const b = { preload: vi.fn() };
    preloadAll(a, null, b)();
    expect(a.preload).toHaveBeenCalledTimes(1);
    expect(b.preload).toHaveBeenCalledTimes(1);
  });

  it('says so when the import fails, and tries again on request', async () => {
    const importFn = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ Hello });
    const Panel = lazyPanel(importFn, 'Hello');
    render(
      <Suspense fallback={null}>
        <Panel.Component name="Fay" />
      </Suspense>,
    );
    const again = await screen.findByRole('button', { name: 'Try again' });
    await act(async () => again.click());
    expect(await screen.findByText('Hello Fay')).toBeInTheDocument();
  });

  it('a dialog that did not load is still a dialog that closes', async () => {
    const onClose = vi.fn();
    const Panel = lazyPanel(() => Promise.reject(new Error('offline')), 'Hello');
    render(
      <Suspense fallback={null}>
        <Panel.Component onClose={onClose} />
      </Suspense>,
    );
    expect(await screen.findByRole('dialog')).toHaveTextContent('Could not open this');
    act(() => screen.getByRole('button', { name: /close/i }).click());
    expect(onClose).toHaveBeenCalled();
  });
});
