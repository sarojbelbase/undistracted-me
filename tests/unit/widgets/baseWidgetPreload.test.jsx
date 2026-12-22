import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { BaseWidget } from '../../../app/widgets/BaseWidget';
import { ExpandButton } from '../../../app/components/ui/ExpandButton';
import { lazyPanel } from '../../../app/widgets/lazyPanel';

global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

describe('BaseWidget preload', () => {
  it('preloads on hover and focus of the options button', () => {
    const preload = vi.fn();
    render(
      <BaseWidget settingsContent={<p>panel</p>} preload={preload}>
        <p>card</p>
      </BaseWidget>,
    );
    const btn = screen.getByRole('button', { name: 'Widget options' });
    fireEvent.pointerEnter(btn);
    fireEvent.focus(btn);
    expect(preload).toHaveBeenCalledTimes(2);
  });

  it('works without a preload prop', () => {
    render(
      <BaseWidget settingsContent={<p>panel</p>}>
        <p>card</p>
      </BaseWidget>,
    );
    const btn = screen.getByRole('button', { name: 'Widget options' });
    expect(() => fireEvent.pointerEnter(btn)).not.toThrow();
  });

  it('opens a lazy settings panel inside the modal', async () => {
    const Panel = lazyPanel(
      () => Promise.resolve({ Settings: () => <p>lazy settings body</p> }),
      'Settings',
    );
    render(
      <BaseWidget settingsContent={<Panel.Component />} settingsTitle="Clock" preload={Panel.preload}>
        <p>card</p>
      </BaseWidget>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Widget options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Settings/ }));
    expect(await screen.findByText('lazy settings body')).toBeInTheDocument();
    expect(screen.getByText('card')).toBeInTheDocument();
  });
});

describe('ExpandButton preload', () => {
  it('preloads on hover and focus', () => {
    const preload = vi.fn();
    render(<ExpandButton label="Open tasks" onClick={() => {}} preload={preload} />);
    const btn = screen.getByRole('button', { name: 'Open tasks' });
    fireEvent.pointerEnter(btn);
    fireEvent.focus(btn);
    expect(preload).toHaveBeenCalledTimes(2);
  });
});
