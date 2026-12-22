import { readFileSync } from 'node:fs';
import { loadFontCss, loadGoogleSans, loadBricolage } from '../../../app/utilities/loadFontCss';
import { loadSourceSerif } from '../../../app/utilities/loadSourceSerif';

const links = () => [...document.head.querySelectorAll('link[rel="stylesheet"]')];

describe('font stylesheet loaders', () => {
  afterEach(() => links().forEach((l) => l.remove()));

  it('adds one stylesheet link per href, however often it is called', () => {
    loadFontCss('/fonts/test.css');
    loadFontCss('/fonts/test.css');
    expect(links().map((l) => l.getAttribute('href'))).toEqual(['/fonts/test.css']);
  });

  it('loads Bricolage Grotesque and Source Serif 4 from the extension, not Google', () => {
    loadBricolage();
    loadSourceSerif();
    const hrefs = links().map((l) => l.getAttribute('href'));
    expect(hrefs).toEqual(['/fonts/bricolage-grotesque.css', '/fonts/source-serif-4.css']);
  });

  it('keeps Google Sans on Google Fonts (not OFL, so not bundled)', () => {
    loadGoogleSans();
    expect(links()[0].getAttribute('href')).toMatch(/^https:\/\/fonts\.googleapis\.com\/css2\?family=Google\+Sans/);
  });

  it('has no render-blocking remote @import in the main font CSS', () => {
    const css = readFileSync('app/assets/css/fonts.css', 'utf8');
    expect(css).not.toMatch(/@import/);
    expect(css).toMatch(/font-display: swap/);
  });
});
