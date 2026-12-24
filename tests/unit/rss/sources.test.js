/** Which feeds are on, what older settings still mean and where a pasted link leads. */
import { describe, expect, it } from 'vitest';
import { activeFeeds, addFeeds, feedAddresses, readSources } from '../../../app/widgets/rss/sources';

const blog = { label: 'Blog', url: 'https://blog.example.com/feed' };
const names = (settings) => activeFeeds(readSources(settings)).map((f) => f.label);

describe('settings from before sources were one list', () => {
  it('shows only the ready-made ones, or only your own', () => {
    const both = { activeFeedIds: ['bbc'], customFeeds: [blog] };
    expect(names({ ...both, sourceMode: 'presets' })).toEqual(['BBC World']);
    expect(names({ ...both, sourceMode: 'custom' })).toEqual(['Blog']);
    expect(names(both)).toEqual(['Blog']);
  });

  it('reads the single feed and the empty list of the first versions', () => {
    expect(names({ feedId: 'dw' })).toEqual(['DW']);
    expect(names({ activeFeedIds: [] })).toHaveLength(3);
  });
});

describe('sources as one list', () => {
  it('mixes both kinds, each address once, and may be empty', () => {
    const own = [blog, { ...blog, label: 'Off', url: 'https://off.example.com', active: false }, { label: 'BBC again', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' }];
    expect(activeFeeds(readSources({ sourceMode: 'all', activeFeedIds: ['bbc', 'hn'], customFeeds: own })).map((f) => f.url)).toEqual([
      'https://feeds.bbci.co.uk/news/world/rss.xml', 'https://news.ycombinator.com/rss', blog.url,
    ]);
    expect(names({ sourceMode: 'all', activeFeedIds: [], customFeeds: [] })).toEqual([]);
  });

  it('adds what is new and valid, and switches on only the first ones of a big file', () => {
    const found = Array.from({ length: 12 }, (_, i) => ({ label: `F${i}`, url: `https://f${i}.example.com`, valid: true }));
    const { own, added, on } = addFeeds([{ ...blog, active: true }], [blog, { label: 'Bad', url: 'x', valid: false }, ...found, found[0]]);
    expect([own.length, added, on]).toEqual([13, 12, 10]);
    expect(own.filter((f) => f.active)).toHaveLength(11);
  });
});

describe('feedAddresses', () => {
  it('tries the link, then where most sites keep their feed', () => {
    expect(feedAddresses(' example.com ')).toEqual(['https://example.com/', 'https://example.com/feed', 'https://example.com/rss.xml']);
    expect(feedAddresses('https://example.com/blog/rss')).toEqual(['https://example.com/blog/rss']);
  });

  it.each(['', 'not a link', 'word', 'ftp://example.com', 'javascript:alert(1)'])('refuses %j', (raw) => {
    expect(feedAddresses(raw)).toEqual([]);
  });
});
