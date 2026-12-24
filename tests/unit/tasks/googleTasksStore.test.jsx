/** The card and the full view share one Google list: opening it asks Google nothing. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';
import { useTasks } from '../../../app/widgets/tasks/useTasks';
import { clearGoogleTasks, getGoogleTasks } from '../../../app/widgets/tasks/googleTasksStore';
import { TASKS_FRESH_MS } from '../../../app/utilities/googleTasks';

vi.mock('../../../app/utilities/googleAuth', async (original) => ({
  ...(await original()),
  getGoogleAuthToken: vi.fn(async () => 'token'),
}));
vi.mock('../../../app/utilities/telemetry', () => ({ track: vi.fn(), TELEMETRY_EVENTS: {} }));

const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const LISTS = { items: [{ id: 'l1' }] };
let titles;
let fetchMock;
/** One refresh is a request for the lists and one for each list. */
const refreshes = () => fetchMock.mock.calls.filter(([url]) => url.includes('/users/@me/lists')).length;

function Tasks({ name }) {
  const { google, loading, failed, toggle } = useTasks();
  return (
    <section aria-label={name}>
      {loading ? <p>loading</p> : null}
      {failed ? <p>failed</p> : null}
      {google.map((t) => (
        <button type="button" key={t.id} aria-pressed={t.completed} onClick={() => toggle(t)}>{t.title}</button>
      ))}
    </section>
  );
}
const Page = ({ open }) => <><Tasks name="card" />{open ? <Tasks name="full" /> : null}</>;
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(20); });
const rows = (name) => [...screen.getByLabelText(name).querySelectorAll('button')].map((b) => b.textContent);

beforeEach(() => {
  vi.useFakeTimers();
  titles = ['Milk', 'Bread'];
  fetchMock = vi.fn(async (url) => (url.includes('/users/@me/lists')
    ? reply(LISTS)
    : reply({ items: titles.map((title, i) => ({ id: `t${i}`, title, status: 'needsAction' })) })));
  vi.stubGlobal('fetch', fetchMock);
  useGoogleAccountStore.setState({ connected: true });
});

afterEach(() => {
  cleanup();
  clearGoogleTasks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  useGoogleAccountStore.setState({ connected: false });
});

describe('Google tasks', () => {
  it('asks once however often the full view is opened, and never shows it empty', async () => {
    const { rerender } = render(<Page />);
    await settle();
    expect(refreshes()).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    for (let i = 0; i < 5; i += 1) {
      rerender(<Page open />);
      // On the very first render, before anything could load.
      expect(rows('full')).toEqual(['Milk', 'Bread']);
      expect(screen.queryByText('loading')).toBeNull();
      await settle();
      rerender(<Page />);
      await settle();
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('has one request on its way when both open at once', async () => {
    render(<Page open />);
    await settle();
    expect(refreshes()).toBe(1);
    expect(rows('card')).toEqual(rows('full'));
  });

  it('refreshes an old list behind the rows', async () => {
    const { rerender } = render(<Page />);
    await settle();
    titles = ['Milk', 'Bread', 'Eggs'];
    await act(async () => { await vi.advanceTimersByTimeAsync(TASKS_FRESH_MS); });
    rerender(<Page open />);
    expect(rows('full')).toEqual(['Milk', 'Bread']);
    expect(screen.queryByText('loading')).toBeNull();
    await settle();
    expect(rows('full')).toEqual(['Milk', 'Bread', 'Eggs']);
    expect(refreshes()).toBe(2);
  });

  it('keeps the rows when Google stops answering, and does not hammer it', async () => {
    const { rerender } = render(<Page />);
    await settle();
    fetchMock.mockImplementation(async () => reply({}, 500));
    await act(async () => { await vi.advanceTimersByTimeAsync(TASKS_FRESH_MS); });
    const before = refreshes();
    for (let i = 0; i < 3; i += 1) {
      rerender(<Page open />);
      await settle();
      rerender(<Page />);
      await settle();
    }
    expect(refreshes()).toBe(before + 1);
    expect(rows('card')).toEqual(['Milk', 'Bread']);
  });

  it('shows a change at once and puts it back when Google refuses', async () => {
    render(<Page />);
    await settle();
    const milk = () => screen.getByRole('button', { name: 'Milk' }).getAttribute('aria-pressed');
    let answer;
    fetchMock.mockImplementationOnce(() => new Promise((done) => { answer = done; }));
    act(() => screen.getByRole('button', { name: 'Milk' }).click());
    expect(milk()).toBe('true');
    await settle();
    await act(async () => { answer(reply({}, 500)); await vi.advanceTimersByTimeAsync(20); });
    expect(milk()).toBe('false');
    expect(refreshes()).toBe(1);
  });

  it('waits for the internet, then loads by itself', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<Page open />);
    act(() => { globalThis.dispatchEvent(new Event('offline')); });
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    online.mockReturnValue(true);
    act(() => { globalThis.dispatchEvent(new Event('online')); });
    await settle();
    expect(rows('full')).toEqual(['Milk', 'Bread']);
    expect(refreshes()).toBe(1);
    online.mockRestore();
  });

  it('forgets everything on sign-out, and an answer that comes later', async () => {
    let answer;
    fetchMock.mockImplementationOnce(() => new Promise((done) => { answer = done; }));
    render(<Page />);
    await settle();
    act(() => useGoogleAccountStore.setState({ connected: false }));
    await act(async () => { answer(reply(LISTS)); await vi.advanceTimersByTimeAsync(20); });
    expect(rows('card')).toEqual([]);
    expect(getGoogleTasks()).toMatchObject({ list: [], at: null, loading: false });
  });
});
