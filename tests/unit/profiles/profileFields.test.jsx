/** The icon row of the add and edit dialogs. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProfileFields } from '../../../app/components/profiles/ProfileFields';

const account = { email: 'asha@example.com', name: 'Asha', picture: 'https://example.com/asha.png' };
const show = (props) => {
  const onChange = vi.fn();
  render(<ProfileFields look={{ name: 'Work', color: 'Mint', icon: 'book' }} onChange={onChange} {...props} />);
  const group = screen.getByRole('radiogroup', { name: 'Icon' });
  return { onChange, group, choices: within(group).getAllByRole('radio') };
};
const names = (choices) => choices.map((c) => c.getAttribute('aria-label'));

afterEach(cleanup);

describe('the Google picture', () => {
  it('is the first choice when the account has one', () => {
    const { choices, onChange } = show({ account });
    expect(names(choices)[0]).toBe('Google picture');
    fireEvent.click(choices[0]);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ icon: 'picture' }));
  });

  it('is not offered without one', () => {
    for (const none of [null, { ...account, picture: null }]) {
      expect(names(show({ account: none }).choices)).not.toContain('Google picture');
      cleanup();
    }
  });

  it('stays in the row while picked, so the row keeps a way in', () => {
    const { choices } = show({ look: { name: 'Work', color: 'Mint', icon: 'picture' }, account: null });
    expect(choices[0].getAttribute('aria-checked')).toBe('true');
    expect(choices[0].tabIndex).toBe(0);
  });

  it('is reached with the arrows', () => {
    const { group, onChange } = show({ look: { name: 'Work', color: 'Mint', icon: 'lotus' }, account });
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ icon: 'picture' }));
  });
});
