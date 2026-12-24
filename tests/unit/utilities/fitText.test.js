import { describe, it, expect } from 'vitest';
import { fitText } from '../../../app/utilities/fitText.js';

// A stand-in font: every character is half an em wide, so expected sizes and
// line breaks can be worked out by hand.
const half = (text, size) => [...text].length * size * 0.5;
const fit = (text, options) => fitText(text, { measure: half, lineHeight: 1.2, min: 10, max: 14, ...options });
const flat = (result) => result.text.replace(/\n/g, ' ');

describe('fitText: size and line breaks', () => {
  it('keeps the design size when the text already fits', () => {
    const r = fit('one two three', { width: 100, height: 40, max: 13.12 });
    expect(r).toMatchObject({ text: 'one two three', fontSize: 13.12, lines: 1, shortened: false });
  });

  it('fills each line before starting the next, as a browser does', () => {
    expect(fit('one two three four', { width: 50, height: 60 }).text).toBe('one two\nthree\nfour');
  });

  it('draws as large as the box allows', () => {
    const text = 'Government unveils sweeping plan to overhaul the national rail network after delays';
    const box = { width: 200, height: 120, max: 60 };
    const r = fit(text, box);
    expect(r.shortened).toBe(false);
    expect(r.fontSize).toBeGreaterThan(10);
    // One pixel more and the whole text no longer fits.
    expect(fit(text, { ...box, min: r.fontSize + 1 }).shortened).toBe(true);
  });

  it('grows a short text to a display size, but not to a poster, when no max is given', () => {
    // At most 60% of the height and 40% of the width.
    const size = (width, height) => fitText('Hi', { width, height, measure: half, min: 10, lineHeight: 1 }).fontSize;
    expect(size(400, 100)).toBe(59);
    expect(size(100, 400)).toBe(39);
  });

  it('reports how wide the text came out', () => {
    expect(fit('one three', { width: 40, height: 60 })).toMatchObject({ text: 'one\nthree', fontSize: 14, width: 35 });
  });

  it('takes the ceiling from the box when max is a function', () => {
    const r = fit('Hi', { width: 200, height: 100, max: ({ width, height }) => Math.min(width, height) / 4 });
    expect(r.fontSize).toBe(25);
  });

  it('shrinks onto one line when told to, whatever the height', () => {
    const r = fit('Kathmandu Metro', { width: 100, height: Infinity, maxLines: 1, min: 8, max: 16 });
    expect(r).toMatchObject({ text: 'Kathmandu Metro', lines: 1, fontSize: 13 });
  });

  it('leaves room under the last line for letters that hang below it', () => {
    // 15 px of line and 5 px for the descenders fill the 20 px.
    expect(fit('gypsy', { width: 200, height: 20, max: 20, lineHeight: 1 }).fontSize).toBe(15);
  });

  it('reports that room as an even margin above and below the lines', () => {
    // Lines of 2 x 14 x 1.2 = 33.6 take 34 px, and 2 px more for the descenders.
    expect(fit('gypsy moths', { width: 50, height: 100, lineHeight: 1.2 })).toMatchObject({ lines: 2, fontSize: 14, overhang: expect.closeTo(1.2) });
    // Never more than the box has.
    expect(fit('gypsy', { width: 200, height: 18.9, lineHeight: 1.2 }).overhang).toBeCloseTo((18.9 - 16.8) / 2, 1);
  });

  it('keeps standalone symbols: they are part of the headline', () => {
    const title = 'Marks & Spencer - profits up | Retail';
    expect(flat(fit(title, { width: 160, height: 90 }))).toBe(title);
  });

  it('collapses runs of white space but never breaks at a no-break space', () => {
    expect(fit('  a \n b\t c ', { width: 200, height: 40 }).text).toBe('a b c');
    expect(fit('Pay Rs.\u00a0500 now', { width: 58, height: 90 }).text.split('\n')).toContain('Rs.\u00a0500');
  });

  it('may break after a hyphen between words, not inside a code or a score', () => {
    expect(fit('a high-temperature test', { width: 80, height: 60 }).text).toBe('a high-\ntemperature\ntest');
    const r = fit('Patch CVE-2026-451 or lose 10-12', { width: 80, height: 90 });
    expect(r.text.split(/\s/)).toEqual(['Patch', 'CVE-2026-451', 'or', 'lose', '10-12']);
  });

  it('gives scripts with marks above and below the letters room, wherever they appear', () => {
    const box = { width: 160, height: 200, lineHeight: 1 };
    expect(fit('CVE-2026: नेपाल राष्ट्र बैंक', box).lineHeight).toBe(1.3);
    expect(fit('Plain Latin 24°C \u{1F327}', box).lineHeight).toBe(1);
  });
});

describe('fitText: words longer than a line', () => {
  it('shrinks first, so a long word stays in one piece', () => {
    expect(fit('internationalisation', { width: 120, height: 100, max: 20 })).toMatchObject({ text: 'internationalisation', fontSize: 12 });
  });

  it('splits with a hyphen only when no size can hold the word', () => {
    for (let width = 45; width < 75; width += 2) {
      const r = fit('internationalisation', { width, height: 200 });
      const lines = r.text.split('\n');
      expect(lines.slice(0, -1).every((l) => l.endsWith('-'))).toBe(true);
      expect(lines.at(-1).length).toBeGreaterThanOrEqual(3);
      expect(lines.join('').replace(/-/g, '')).toBe('internationalisation');
    }
  });

  it('breaks an address after its separators and adds nothing to it', () => {
    const url = 'https://example.com/some/long/path/to/release_notes';
    const r = fit(url, { width: 80, height: 120 });
    expect(r.text.replace(/\n/g, '')).toBe(url);
    expect(r.text.split('\n').slice(0, -1).every((l) => /[/_.]$/.test(l))).toBe(true);
  });

  it('does not shrink a headline just to keep an address in one piece', () => {
    // Whole, the address would fit a line at 10 px.
    const r = fit('Show HN: https://example.com/a/b', { width: 120, height: 80 });
    expect(r.fontSize).toBe(14);
    expect(r.text).toBe('Show HN: https://\nexample.com/a/b');
    // Not inside the name of the site.
    expect(fit('See https://github.com/some-team', { width: 140, height: 80 }).text).toBe('See https://\ngithub.com/some-team');
  });

  it('breaks scripts that are written without spaces, with no line starting on closing punctuation', () => {
    const text = '東京都心で大雪、交通機関に影響。気象庁が「警報級」の可能性を発表しました。';
    for (let width = 70; width < 200; width += 7) {
      const r = fitText(text, { width, height: 400, min: 10, max: 14, lineHeight: 1.2, measure: (t, s) => [...t].length * s });
      expect(r.lines).toBeGreaterThan(1);
      expect(r.text.replace(/\n/g, '')).toBe(text);
      expect(r.text.split('\n').filter((l) => /^[、。」]/.test(l) || /「$/.test(l))).toEqual([]);
    }
  });

  it('never splits a Devanagari letter group', () => {
    const word = 'विश्वविद्यालयअध्यक्षकार्यालय';
    for (let width = 20; width < 60; width += 5) {
      const r = fit(word, { width, height: 400 });
      expect(r.text.replace(/\n/g, '')).toBe(word);
      // No line starts on a vowel sign or ends on the sign that joins two letters.
      expect(r.text.split('\n').filter((l) => /^\p{M}|\u094d$/u.test(l))).toEqual([]);
    }
  });
});

describe('fitText: text that is too long at the smallest size', () => {
  const small = (text, chars, lines) => fit(text, { width: chars * 5, height: lines * 12 + 2 });

  it('ends at a whole sentence', () => {
    const r = small('The first sentence is complete. The second one goes on and on for a very long while', 20, 3);
    expect(r).toMatchObject({ shortened: true });
    expect(flat(r)).toBe('The first sentence is complete.');
  });

  it('weighs an ending by the room it fills, not by its number of words', () => {
    // Two words of the five that fit, but half of the line.
    expect(flat(small('temperature rising. layers becoming a liability.', 37, 1))).toBe('temperature rising.');
  });

  it('prefers a whole sentence down to a third of the room, not less', () => {
    expect(flat(small("sky cleared. temperature didn't get the message.", 31, 1))).toBe('sky cleared.');
    expect(flat(small('Wait! Trains run again after the storm', 23, 1))).toBe('Wait! Trains run again');
  });

  it('ends at a clause and drops its comma', () => {
    const r = small('Ministers unveil a plan to fix the railways, blaming decades of neglect and rising costs for the delay', 20, 3);
    expect(flat(r)).toBe('Ministers unveil a plan to fix the railways');
  });

  it('ends before a connecting word, so no phrase is left hanging', () => {
    const title = 'Government unveils sweeping plan to overhaul national rail network after years of delays and overruns';
    expect(flat(small(title, 20, 4))).toBe('Government unveils sweeping plan to overhaul national rail network');
    // There is room for 'after years' here, but it would make no sense.
    expect(flat(small(title, 24, 4))).toBe('Government unveils sweeping plan to overhaul national rail network');
    expect(flat(small(title, 20, 5))).toBe('Government unveils sweeping plan to overhaul national rail network after years of delays');
  });

  it('does not end on an article or a helper verb', () => {
    expect(flat(small('Storm hits the coast', 14, 1))).toBe('Storm hits');
  });

  it('ends inside an address rather than leaving half the box empty', () => {
    const r = small('Show HN: https://github.com/some-organization/a-really-long-repository-name/releases', 20, 3);
    expect(flat(r)).toBe('Show HN: https:// github.com/some- organization/a');
  });

  it('does not take an abbreviation for the end of a sentence', () => {
    const r = small('Officials in the U.S. said Mr. Smith would travel to Geneva this week with a delegation', 20, 2);
    expect(flat(r)).not.toMatch(/(U\.S\.|Mr\.)$/);
  });

  it('never adds an ellipsis and never cuts through a word', () => {
    const text = 'Lawmakers prepare competing bills that would reshape how former officials can be prosecuted';
    for (let lines = 1; lines < 6; lines++) {
      const r = small(text, 24, lines);
      expect(r.text).not.toMatch(/…|\.\.\./);
      expect(text.startsWith(flat(r))).toBe(true);
      expect(text[flat(r).length] ?? ' ').toBe(' ');
    }
  });
});

describe('fitText: limits', () => {
  it('returns null when there is nothing to draw or no room for one line', () => {
    expect(fit('', { width: 100, height: 100 })).toBe(null);
    expect(fit('   ', { width: 100, height: 100 })).toBe(null);
    expect(fit('text', { width: 0, height: 0 })).toBe(null);
    expect(fit('text', { width: 100, height: 9 })).toBe(null);
  });

  it('holds when the font runs wider at small sizes than its large size predicts', () => {
    // Hinted text on a standard-density screen: letters snap to whole pixels.
    const hinted = (text, size) => half(text, size) * (size < 40 ? 1.07 : 1);
    const width = 118;
    const r = fit('Scientists discover superconductors in everyday materials', { width, height: 80, max: 30, measure: hinted });
    for (const line of r.text.split('\n')) expect(hinted(line, r.fontSize)).toBeLessThanOrEqual(width + 0.5);
  });

  it('tells whether a word had to be split', () => {
    for (const lineHeight of [1.2, [1, 1.3]]) {
      const ink = (part, size) => ({ up: size * 0.4, down: size * 0.4 });
      const box = { width: 60, height: 200, max: 14, min: 10, ink, lineHeight };
      expect(fit('Internationalization', box).split).toBe(true);
      expect(fit('An everyday word', box).split).toBe(false);
      expect(fit('A high-temperature', { ...box, width: 80 }).split).toBe(false);
    }
  });

  it('splits a long word by the width of its letters, not by their number', () => {
    const uneven = (text, size) => [...text].reduce((sum, letter) => sum + size * (letter === 'W' ? 1 : 0.25), 0);
    const text = 'WWWWWWiiiiiiiiiiiiWWiiii';
    for (const lineHeight of [1.2, [1, 1.3]]) {
      const ink = (part, size) => ({ up: size * 0.4, down: size * 0.4 });
      const r = fit(text, { width: 60, height: 200, max: 14, measure: uneven, ink, lineHeight });
      for (const line of r.text.split('\n')) expect(uneven(line, r.fontSize)).toBeLessThanOrEqual(60.5);
      expect(r.text.replace(/[\n-]/g, '')).toBe(text);
    }
  });

  it('measures each word once, not once per size it tries', () => {
    let calls = 0;
    const counting = (text, size) => { calls += 1; return half(text, size); };
    const text = 'Live updates: Supreme Court to hear arguments on presidential immunity as protesters gather outside';
    const r = fit(text, { width: 200, height: 130, max: 76, measure: counting });
    expect(r.lines).toBeGreaterThan(2);
    expect(calls).toBeLessThanOrEqual(text.split(' ').length + 1 + r.lines);
  });

  it('stays inside the box and keeps every word for any text, width and height', () => {
    let seed = 7;
    const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const words = 'a of the storm hits Kathmandu overnight, officials say & warn: high-altitude flights cancelled internationally (again) 2026-27 नेपाल https://a.example/b/c'.split(' ');
    for (let i = 0; i < 1500; i++) {
      const text = Array.from({ length: 1 + random(40) }, () => words[random(words.length)]).join(' ');
      const box = { width: 40 + random(400), height: 14 + random(300), max: 10 + random(80) };
      const r = fit(text, box);
      if (!r) { expect(box.height).toBeLessThan(16); continue; }
      const lines = r.text.split('\n');
      expect(lines.length).toBe(r.lines);
      for (const line of lines) expect(half(line, r.fontSize)).toBeLessThanOrEqual(box.width + 0.5);
      expect(r.lines * r.fontSize * r.lineHeight).toBeLessThanOrEqual(box.height + 0.01);
      expect(r.fontSize).toBeGreaterThanOrEqual(10);
      expect(r.fontSize).toBeLessThanOrEqual(box.max);
      const bare = (s) => s.replace(/[\s-]/g, '');
      if (r.shortened) expect(bare(text).startsWith(bare(r.text).replace(/[,;:(]+$/, ''))).toBe(true);
      else expect(bare(r.text)).toBe(bare(text));
    }
  });
});

// A range of line heights fills the box: the letters run from its top edge to
// its bottom edge. Ink is what a letter covers, from the middle of its line.
describe('fitText: a text that fills its box', () => {
  const DEVANAGARI = /\p{sc=Deva}/u;
  const ink = (text, size) => {
    const tall = DEVANAGARI.test(text);
    return { up: size * (tall ? 0.66 : 0.37), down: size * (tall ? 0.67 : /[gjpqy]/.test(text) ? 0.57 : 0.35) };
  };
  const fill = (text, box) => fitText(text, { measure: half, ink, min: 10, lineHeight: [1, 1.25], ...box });
  const linesIn = (r) => r.text.split('\n');
  const inkHeight = (r) => {
    const lines = linesIn(r);
    return ink(lines[0], r.fontSize).up + (lines.length - 1) * r.lineHeight * r.fontSize + ink(lines.at(-1), r.fontSize).down;
  };
  /** Room between the marks of neighbouring lines, in px. Below zero they collide. */
  const clearance = (r) => {
    const lines = linesIn(r).map((line) => ink(line, r.fontSize));
    return Math.min(...lines.slice(1).map((line, i) => r.lineHeight * r.fontSize - lines[i].down - line.up));
  };

  const HEADLINES = [
    'Government unveils sweeping plan to overhaul national rail network after years of delays',
    'Scientists discover high-temperature superconductors in everyday materials',
    'Show HN: A tiny Lisp that fits in a boot sector',
    'Why the global economy is slowing',
  ];
  const NEPALI = [
    'काठमाडौं उपत्यकामा वायु प्रदूषणको स्तर खतरनाक बिन्दुमा, विद्यालय तीन दिन बन्द गर्ने सरकारको निर्णय',
    'विश्वविद्यालयको परीक्षा तालिका सार्वजनिक, असोजदेखि सुरु हुने',
    'सुनको मूल्यमा फेरि उछाल, तोलाको एक लाख सत्तरी हजार पुग्यो',
  ];

  it.each([...HEADLINES, ...NEPALI])('leaves no gap above or below: %s', (text) => {
    for (const [width, height] of [[198, 128], [198, 241], [251, 101], [189, 146], [150, 110]]) {
      const r = fill(text, { width, height });
      expect(r.shortened).toBe(false);
      expect(inkHeight(r)).toBeLessThanOrEqual(height + 0.01);
      expect(inkHeight(r)).toBeGreaterThan(height * 0.95);
    }
  });

  it('is laid out as tall as its letters, so the box decides where spare room goes', () => {
    const r = fill(HEADLINES[0], { width: 198, height: 128 });
    expect(r.height).toBeCloseTo(inkHeight(r), 5);
    expect(r.above + r.lines * r.lineHeight * r.fontSize + r.below).toBeCloseTo(r.height, 5);
    expect(r.above).toBeCloseTo(ink('G', r.fontSize).up - (r.lineHeight * r.fontSize) / 2, 5);
  });

  it('opens the lines up within the range, and no further', () => {
    for (let height = 60; height <= 260; height += 5) {
      for (const text of HEADLINES) {
        const r = fill(text, { width: 200, height });
        expect(r.lineHeight).toBeGreaterThanOrEqual(1);
        expect(r.lineHeight).toBeLessThanOrEqual(1.25);
      }
    }
  });

  it('puts two words on two lines when one line would leave a hole', () => {
    expect(fill('Nepal wins', { width: 198, height: 128, max: 58 }).text).toBe('Nepal\nwins');
    expect(fill('नेपाल विजयी', { width: 198, height: 128, max: 58 }).text).toBe('नेपाल\nविजयी');
  });

  it('lets two short words fill a box that is taller than wide', () => {
    const r = fill('We win', { width: 198, height: 230 });
    expect(r.text).toBe('We\nwin');
    expect(inkHeight(r)).toBeGreaterThan(230 * 0.9);
  });

  it('keeps a word that cannot fill the box at its largest size', () => {
    const r = fill('Earthquake', { width: 198, height: 128, max: 58 });
    expect(r).toMatchObject({ text: 'Earthquake', fontSize: 39.5, lines: 1 });
    expect(r.height).toBeCloseTo(39.5 * (0.37 + 0.57), 5);
  });

  it('never lets the marks of two Devanagari lines touch', () => {
    for (const text of NEPALI) {
      for (let height = 40; height <= 260; height += 10) expect(clearance(fill(text, { width: 180, height }))).toBeGreaterThan(0);
    }
  });

  it('keeps the same share of air in Devanagari, which starts from looser lines', () => {
    const r = fill('नेपाल राष्ट्र बैंक', { width: 60, height: 400, max: 14 });
    expect(r.lines).toBe(3);
    expect(r.lineHeight).toBeCloseTo((0.66 + 0.67 + 0.04) * 1.25, 5);
  });

  it.each([
    ['aaaaaaaaa aaaaaaaaa aaaaaaaaaa aaaaaa', 'aaaaaaaaa aaaaaaaaa\naaaaaaaaaa aaaaaa'],
    ['दशैंको छुट्टीमा सपरिवार पोखरा यात्रा', 'पोखरा यात्रा'],
    // A longer word may stand alone: the line above it reads better whole.
    ['Flight to Pokhara', 'Flight to\nPokhara'],
  ])('gives a short last word company from the line above: %s', (text, end) => {
    const chars = text.startsWith('F') ? 10 : 30;
    const r = fill(text, { width: chars * 10, height: 60, max: 20, maxLines: 2 });
    expect(r.fontSize).toBe(20);
    expect(r.text.endsWith(end)).toBe(true);
  });

  it('takes no more lines than it needs once it has the size it may have', () => {
    const r = fill('Bore: A person who talks when you wish him to listen.', { width: 300, height: 1000, max: 20 });
    expect(r.fontSize).toBe(20);
    expect(r.lines).toBe(2);
  });

  it('evens out its lines instead of ending on a lonely word', () => {
    // Taken greedily the last line would be "it." alone.
    const r = fill('to prove that they can get elected and then prove it.', { width: 200, height: 1000, min: 16, max: 16, maxLines: 3 });
    expect(r.lines).toBe(3);
    const lengths = linesIn(r).map((line) => line.length);
    expect(lengths.at(-1)).toBeGreaterThan(8);
    expect(Math.max(...lengths) * 8).toBeLessThanOrEqual(200);
  });

  it('takes the height its lines need when the box is open below', () => {
    const r = fill('Renew the travel insurance', { width: 90, height: Infinity, min: 11, max: 11, maxLines: 3 });
    expect(r).toMatchObject({ lines: 2, lineHeight: 1, fontSize: 11 });
    expect(r.height).toBeCloseTo(11 * (0.37 + 1 + 0.35), 5);
  });

  it('prefers larger type in more lines to small type in one', () => {
    const r = fill('Renew the travel insurance', { width: 90, height: Infinity, min: 6, max: 14, maxLines: 3 });
    expect(r.fontSize).toBe(14);
  });

  it('ends a text early that is too long, and still fills the box', () => {
    const long = `${HEADLINES[0]}, officials said, ${HEADLINES[1]}, ${HEADLINES[3]}`;
    const r = fill(long, { width: 90, height: 74, min: 11 });
    expect(r.shortened).toBe(true);
    expect(r.height).toBeGreaterThan(74 * 0.9);
  });

  it('returns null without room for one line', () => {
    expect(fill('text', { width: 100, height: 6 })).toBe(null);
  });

  it('holds for any text, width and height, in both scripts', () => {
    let seed = 11;
    const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const pools = [HEADLINES, NEPALI].map((texts) => texts.join(' ').split(' '));
    let holes = 0;
    let roomy = 0;
    for (let i = 0; i < 1500; i++) {
      const pool = pools[i % 2];
      const text = Array.from({ length: 1 + random(30) }, () => pool[random(pool.length)]).join(' ');
      const box = { width: 60 + random(300), height: 20 + random(260) };
      const r = fill(text, box);
      if (!r) { expect(box.height).toBeLessThan(24); continue; }
      const lines = linesIn(r);
      expect(lines.length).toBe(r.lines);
      for (const line of lines) expect(half(line, r.fontSize)).toBeLessThanOrEqual(box.width + 0.5);
      expect(r.height).toBeLessThanOrEqual(box.height + 0.01);
      if (r.lines > 1) expect(clearance(r)).toBeGreaterThan(0);
      if (!r.shortened) expect(r.text.replace(/[\s-]/g, '')).toBe(text.replace(/[\s-]/g, ''));
      // In a narrow box the longest word decides the size, whatever room is left.
      if (r.lines >= 4 && box.width > 150) { roomy += 1; holes += r.height < box.height * 0.9 ? 1 : 0; }
    }
    expect(roomy).toBeGreaterThan(500);
    expect(holes / roomy).toBeLessThan(0.01);
  });
});
