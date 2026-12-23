/** ProfileCoachMark: a hint for the page, never something on top of a dialog. */
import { beforeEach, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ProfileCoachMark } from '../../../app/components/ui/ProfileCoachMark';
import { Modal } from '../../../app/components/ui/Modal';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';

const anchorRef = { current: document.createElement('button') };
const hint = () => screen.queryByText('Switch profiles here');
const layerOf = (node) => {
  for (let n = node; n; n = n.parentElement) if (n.style.zIndex) return Number(n.style.zIndex);
  throw new Error('no layer set');
};

beforeEach(() => {
  localStorage.clear();
  useProfilesStore.setState({ profiles: [{ id: 'default', name: 'Default' }, { id: 'work', name: 'Work' }] });
});

it('stays below an open dialog and leaves Escape to it', () => {
  const page = (dialog) => (
    <>
      <ProfileCoachMark anchorRef={anchorRef} />
      {dialog ? <Modal onClose={() => {}} ariaLabel="Settings">Settings</Modal> : null}
    </>
  );
  const { rerender } = render(page(true));
  expect(layerOf(hint())).toBeLessThan(layerOf(screen.getByRole('dialog')));

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(hint()).toBeInTheDocument();

  rerender(page(false));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(hint()).toBeNull();
});
