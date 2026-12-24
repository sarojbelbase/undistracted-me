/** The one-time question for a rating: when it comes and how it ends. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReviewPrompt } from '../../../app/components/ReviewPrompt';
import { useReviewPromptStore } from '../../../app/components/ReviewPrompt/reviewPromptStore';

vi.mock('../../../app/utilities/online', async (load) => ({ ...(await load()), isOnline: vi.fn(() => true) }));
const { isOnline } = await import('../../../app/utilities/online');

const store = () => useReviewPromptStore.getState();
const saved = () => JSON.parse(localStorage.getItem('review_prompt'));

beforeEach(() => {
  localStorage.clear();
  isOnline.mockReturnValue(true);
  useReviewPromptStore.setState({ open: false, dismissed: false, focusSessionCount: 11 });
});

describe('the review prompt', () => {
  it('comes after a focus session and says how many there were', () => {
    store().recordFocusSession();
    render(<ReviewPrompt />);
    expect(screen.getByRole('dialog', { name: 'Enjoying Undistracted Me?' })).toHaveTextContent('You finished 12 focus sessions');
    expect(screen.getByRole('link', { name: /Rate on Chrome Web Store/ }).href).toContain('chromewebstore.google.com');
    expect(screen.getByRole('button', { name: 'No thanks' })).toHaveFocus();
  });

  it('waits while there is no internet, but counts on', () => {
    isOnline.mockReturnValue(false);
    store().recordFocusSession();
    expect(store().open).toBe(false);
    expect(saved().focusSessionCount).toBe(12);
  });

  it('only "No thanks" and the link end it for good', () => {
    useReviewPromptStore.setState({ open: true });
    const { rerender } = render(<ReviewPrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(store()).toMatchObject({ open: false, dismissed: false });

    useReviewPromptStore.setState({ open: true });
    rerender(<ReviewPrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'No thanks' }));
    expect(store()).toMatchObject({ open: false, dismissed: true });
    expect(saved().dismissed).toBe(true);
  });
});
