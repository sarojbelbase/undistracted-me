import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../app/utilities/notchMirrors', () => ({ writeNotchBookmarks: vi.fn() }));

const { matchBookmarks } = await import('../../../app/components/CommandPalette/index.jsx');

const list = [
  { url: 'https://github.com/sarojbelbase', title: 'My repos' },
  { url: 'https://mail.google.com', title: 'Mail' },
  { url: 'https://hamropatro.com', title: '' },
  { url: 'https://a.com', title: 'gA' }, { url: 'https://b.com', title: 'gB' },
  { url: 'https://c.com', title: 'gC' }, { url: 'https://d.com', title: 'gD' },
];

describe('matchBookmarks', () => {
  it('matches the name or the host, ignoring case', () => {
    expect(matchBookmarks(list, 'REPOS').map((b) => b.url)).toEqual(['https://github.com/sarojbelbase']);
    expect(matchBookmarks(list, 'hamro').map((b) => b.url)).toEqual(['https://hamropatro.com']);
  });

  it('returns nothing for an empty query', () => {
    expect(matchBookmarks(list, '  ')).toEqual([]);
  });

  it('caps the results at four', () => {
    expect(matchBookmarks(list, 'g')).toHaveLength(4);
  });
});
