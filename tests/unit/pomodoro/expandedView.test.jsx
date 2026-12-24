/** The one place for focus numbers: figures, a bar a day and the sessions under them. */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { PomodoroExpandedView } from '../../../app/widgets/pomodoro/Expanded/ExpandedView';
import { PomodoroSettings } from '../../../app/widgets/pomodoro/Settings';

const at = (daysAgo, hour) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysAgo, hour).getTime();
};
const session = (id, completedAt, over) => ({ id, completedAt, preset: '25 min', duration: 1500, type: 'focus', note: '', completed: true, ...over });

describe('Pomodoro focus history', () => {
  beforeEach(() => localStorage.clear());
  const open = (history) => {
    localStorage.setItem('pomodoro_history', JSON.stringify(history));
    render(<PomodoroExpandedView onClose={() => {}} />);
  };

  it('shows the figures, and a bar shows the sessions of its day', () => {
    open([
      session('a', at(0, 0), { note: 'Write intro' }),
      session('b', at(1, 9), { note: 'Fix tests', host: 'github.com' }),
      session('c', at(1, 10), { completed: false, elapsed: 420 }),
    ]);
    expect(screen.getByText('2 days')).toBeTruthy();
    expect(screen.getByText('Stopped after 7 of 25 min')).toBeTruthy();
    expect(screen.getByText('9:00 AM on github.com')).toBeTruthy();

    const bar = within(screen.getByRole('group')).getByRole('button', { name: 'Yesterday: 25 min' });
    fireEvent.click(bar);
    expect(bar.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('Write intro')).toBeNull();
    expect(screen.getByText('Fix tests')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show every day' }));
    expect(screen.getByText('Write intro')).toBeTruthy();
  });

  it('searches the notes of every day and says when nothing fits', () => {
    open([session('a', at(0, 0), { note: 'Write intro' }), session('b', at(30, 9), { note: 'Fix tests' })]);
    const search = screen.getByLabelText('Search notes and sessions');
    fireEvent.change(search, { target: { value: 'fix' } });
    expect(screen.queryByText('Write intro')).toBeNull();
    expect(screen.queryByRole('group')).toBeNull();
    fireEvent.change(search, { target: { value: 'nothing like it' } });
    expect(screen.getByText('No matching sessions')).toBeTruthy();
  });

  it('says how to begin when there is no session', () => {
    open([]);
    expect(screen.getByText('No focus sessions yet')).toBeTruthy();
  });

  it('keeps numbers out of the settings and asks for a break length only with breaks on', () => {
    render(<PomodoroSettings id="pomodoro" />);
    expect(screen.queryByText(/streak/i)).toBeNull();
    expect(screen.queryByText('Break length')).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Breaks' }));
    expect(screen.getByRole('radiogroup', { name: 'Break length' })).toBeTruthy();
  });
});
