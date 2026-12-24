/** What a page says about a watch, what counts as a change and how it is put in words. */
import { describe, expect, it } from 'vitest';
import { adoptOldWatch, applyReading, changedWords, readPage } from '../../../app/widgets/watcher/reading';
import { changeLine, describeWatch, problemOf } from '../../../app/widgets/watcher/describe';
import { cleanTitle, hashText, textBlocks } from '../../../app/widgets/watcher/utils';

const html = (body, title = 'Camera lens | Example Shop') => `<html><head><title>${title}</title></head><body>${body}</body></html>`;
const base = { url: 'https://shop.example.com/lens', title: 'Lens', enabled: true, signature: null, value: null };

/** Look at each page in turn, as the checks do. Gives the watch after the last one. */
function look(watch, ...pages) {
  return pages.reduce((w, page, i) => {
    const reading = readPage(html(page), w);
    return { ...w, ...applyReading(adoptOldWatch(w, reading), reading, 1000 * (i + 1)) };
  }, { ...base, ...watch });
}
const said = (watch) => {
  const { now, was, delta } = describeWatch(watch);
  return [now, was, delta?.text].filter(Boolean).join(' | ');
};

describe('a price', () => {
  it('says what it is, what it was and the difference', () => {
    const watch = look({ kind: 'price' }, '<p><span>$</span><span>499</span></p>', '<b>$449.00</b>');
    expect(watch).toMatchObject({ value: '$449.00', prevValue: '$499', newChange: true, lastChangedAt: 2000 });
    expect(said(watch)).toBe('$449 | was $499 | $50 less');
    expect(changeLine(watch)).toBe('$449, was $499');
  });

  it('says when it comes and when it goes', () => {
    const none = look({ kind: 'price' }, '<p>Coming soon</p>');
    expect(said(none)).toBe('Not on the page yet');
    const there = look(none, '<p>$20</p>');
    expect(said(there)).toBe('Now on the page: $20');
    expect(said(look(there, '<p>Coming soon</p>'))).toBe('No longer there | was $20');
  });

  it('keeps the changes it saw, newest first and not for ever', () => {
    const prices = Array.from({ length: 14 }, (_, i) => `<p>$${100 + i}</p>`);
    const watch = look({ kind: 'price' }, ...prices);
    expect(watch.history).toHaveLength(10);
    expect(watch.history[0]).toMatchObject({ type: 'price', from: '$112', to: '$113' });
  });
});

describe('one part of a page', () => {
  const part = { kind: 'part', selector: '#s', part: 'Stock' };

  it('was blank and now is not', () => {
    const watch = look(part, '<p id="s"></p>', '<p id="s">3 left</p>');
    expect(watch).toMatchObject({ newChange: true, there: true });
    expect(said(watch)).toBe('Now on the page: 3 left');
  });

  it('is gone when the element is, instead of reading the rest of the page', () => {
    const watch = look(part, '<p id="s">3 left</p><p>Menu</p>', '<p>Menu</p>');
    expect(said(watch)).toBe('No longer there | was “3 left”');
    expect(watch.value).toBeNull();
  });

  it('shows only the words that differ in a long text', () => {
    const long = (day) => `<p id="s">Our office is open on every working day and the next visit is on ${day} in the main building</p>`;
    expect(said(look(part, long('Monday'), long('Friday')))).toBe('Friday | was “Monday”');
    expect(changedWords('a b', 'a c')).toEqual({ from: 'a b', to: 'a c' });
  });

  it('reports nothing the first time, or when nothing moved', () => {
    const watch = look(part, '<p id="s">3 left</p>', '<p id="s"> 3  left </p>');
    expect(watch.newChange).toBeFalsy();
    expect(watch.history ?? []).toHaveLength(0);
    expect(said(watch)).toBe('3 left');
  });
});

describe('a word', () => {
  const word = { kind: 'word', word: 'In stock' };

  it('shows up and goes away', () => {
    const missing = look(word, '<p>Sold out</p>');
    expect(said(missing)).toBe('“In stock” is not there yet');
    const there = look(missing, '<button>in stock</button>');
    expect(said(there)).toBe('“In stock” is on the page now');
    expect(said(look(there, '<p>Sold out</p>'))).toBe('“In stock” is gone');
  });

  it('ignores everything else that changes', () => {
    const watch = look(word, '<p>In stock. Ships Monday</p>', '<p>In stock. Ships Friday</p>');
    expect(watch.newChange).toBeFalsy();
  });
});

describe('anything new on a page', () => {
  const page = { kind: 'page' };

  it('says which sentence is new', () => {
    const watch = look(page, '<h1>News</h1><p>First story</p>', '<h1>News</h1><p>Second story</p><p>Third one</p><p>First story</p>');
    expect(said(watch)).toBe('New: Second story | and 1 more');
  });

  it.each([
    ['times and dates', '<p>Updated Dec 3, 2026 at 10:15</p>', '<p>Updated Dec 4, 2026 at 11:20</p>'],
    ['ages', '<p>Posted 3 minutes ago</p>', '<p>Posted 2 hours ago</p>'],
    ['counters', '<p>1,204 views and 12 comments</p>', '<p>1.9k views and 40 comments</p>'],
    ['menus and footers', '<nav>Home</nav><p>Hello there</p>', '<nav>Home Sale</nav><p>Hello there</p><footer>New hours</footer>'],
    ['code', '<p>Hello there</p><script>let a = 1</script>', '<p>Hello there</p><script>let a = 2</script>'],
    ['something that went away', '<p>One story</p><p>Two story</p>', '<p>One story</p>'],
  ])('ignores %s', (_, before, after) => {
    expect(look(page, before, after).newChange).toBeFalsy();
  });

  it('does not call text new that takes turns', () => {
    const [a, b] = ['<p>Main story</p><p>Buy a bike</p>', '<p>Main story</p><p>Buy a boat</p>'];
    const seen = look(page, a, b);
    expect(look({ ...seen, newChange: false }, a, b, a).newChange).toBeFalsy();
  });

  it('was blank and now is not', () => {
    expect(said(look(page, '', '<p>Hello there</p>'))).toBe('Now on the page: Hello there');
  });
});

describe('a watch from before', () => {
  const old = (over) => ({ ...base, selector: '', regex: '', lastCheckedAt: 1, ...over });

  it('keeps a real change of its price', () => {
    const watch = look(old({ value: '$50', signature: hashText('$50') }), '<p>$40</p>');
    expect(said(watch)).toBe('$40 | was $50 | $10 less');
  });

  it('starts over quietly on a whole page, which was read in another way', () => {
    const watch = look(old({ value: 'Home Sale Hello', signature: 'x' }), '<p>Hello there</p>');
    expect(watch.kind).toBe('page');
    expect(watch.newChange).toBeFalsy();
    expect(look(watch, '<p>Hello there</p><p>Brand new</p>').newChange).toBe(true);
  });

  it('keeps a change nobody has read', () => {
    const watch = look(old({ value: '$40', prevValue: '$50', signature: 'x', newChange: true, lastChangedAt: 5 }), '<p>$40</p>');
    expect(watch.newChange).toBe(true);
    expect(said(watch)).toBe('$40 | was $50 | $10 less');
  });

  it('starts over when its part had been missing and the whole page was compared', () => {
    const watch = look(old({ selector: '#s', value: 'Home Sale Hello…', signature: 'x' }), '<p id="s">3 left</p>');
    expect(watch.newChange).toBeFalsy();
    expect(watch.value).toBe('3 left');
  });
});

describe('reading', () => {
  it('does not take a "prove you are human" page for the page', () => {
    expect(() => readPage(html('<h1>Are you a human?</h1>'), base)).toThrow('blocked');
  });

  it('puts split-up words back together', () => {
    expect(textBlocks('<p>H<sub>2</sub>O</p><li>Price&nbsp;<span>$</span><span>4</span><sup>.50</sup></li><p>It&#39;s &amp;lt;</p>'))
      .toEqual(['H2O', 'Price $4.50', "It's &lt;"]);
  });

  it.each([
    ['Camera lens | Example Shop', 'Camera lens'],
    ['Example: Changelog', 'Example: Changelog'],
    ['Shop - Camera lens', 'Camera lens'],
    ['Example', 'Example'],
  ])('names a page after itself: %s', (title, name) => {
    expect(cleanTitle(title, 'https://shop.example.com/')).toBe(name);
  });

  it('says why a page could not be read', () => {
    expect(problemOf('HTTP 404')).toBe('This page no longer exists');
    expect(problemOf('HTTP 503')).toBe('The site has a problem');
    expect(problemOf('blocked')).toBe('The site does not let us read it');
    expect(problemOf('The operation timed out')).toBe('Could not reach the site');
  });
});
