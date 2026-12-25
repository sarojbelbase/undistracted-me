import { vi } from 'vitest';

// Not in the context below: the hook keeps the first one it gets.
let condensedEm = 0.5;

/**
 * jsdom lays nothing out and draws no text. This stands in for both, so a
 * component using useFitText can be tested: boxes take their size from
 * `sizes` ({ '.selector': [width, height] }) and every letter is half an em
 * wide, as tall as in Google Sans and Hind. Marks that sit on a letter take no
 * width. `condensed` is the width of Latin in League Gothic, really 0.28 em.
 * Call it in beforeEach; vi.restoreAllMocks() undoes it.
 */
export const stubTextLayout = (sizes, { condensed = 0.5 } = {}) => {
  condensedEm = condensed;
  const context = {
    font: '',
    letterSpacing: '0px',
    measureText(text) {
      const size = Number(this.font.match(/([\d.]+)px/)[1]);
      const devanagari = /\p{sc=Deva}/u.test(text);
      const tail = /[gjpqy]/.test(text) ? 0.23 : 0;
      const em = !devanagari && this.font.includes('League Gothic') ? condensedEm : 0.5;
      return {
        width: [...text.replace(/\p{Mn}/gu, '')].length * (size * em + parseFloat(this.letterSpacing)),
        fontBoundingBoxAscent: size * 0.97,
        fontBoundingBoxDescent: size * 0.29,
        actualBoundingBoxAscent: size * (devanagari ? 1.04 : 0.72),
        actualBoundingBoxDescent: size * (devanagari ? 0.39 : tail),
      };
    },
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const match = Object.keys(sizes).find((selector) => element.matches(selector));
    if (!match) return real(element, pseudo);
    const [width, height] = sizes[match];
    return { width: `${width}px`, height: `${height}px`, boxSizing: 'content-box', getPropertyValue: () => '' };
  });
};

/** The room fitted texts take in their box: their letters, and `gap` px between them. */
export const heightOf = (elements, gap = 0) => [...elements].reduce((sum, el) => {
  const lines = el.textContent.split('\n').length;
  const [above, below] = el.style.marginBlock.split(' ').map(parseFloat);
  return sum + lines * parseFloat(el.style.fontSize) * Number(el.style.lineHeight) + above + below;
}, gap * (elements.length - 1));
