/**
 * ─── Surface textures: paper fibre + comic Ben-Day print ─────────────────────
 *
 * Every texture is a small SVG tile inlined as a data-URI. The browser
 * rasterises each tile once and reuses it as a plain bitmap, so there is no
 * per-frame filter cost and no layout or paint churn on scroll or drag.
 *
 *   paperTexture(dark)  : tooth (lit noise) + hand-placed fibres + mottling
 *   comicTexture(dark)  : newsprint grain + two misregistered halftone dot
 *                         lattices that fade out toward the top-left corner
 *
 * Both return { image, size } to drop into --card-texture / --card-texture-size.
 * Layer order in `image` matches the comma list in `size`.
 */

const enc = (svg) =>
  `url("data:image/svg+xml,${svg
    .replace(/%/g, "%25")
    .replace(/</g, "%3C")
    .replace(/>/g, "%3E")
    .replace(/#/g, "%23")
    .replace(/"/g, "'")
    .replace(/\s+/g, " ")}")`;

// Deterministic PRNG so the fibre layout is identical on every load.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f1 = (n) => Math.round(n * 10) / 10;

/** Short curved fibres, drawn wrapped so the tile repeats without seams. */
function fibres(seed, count, size, stroke, widthMax) {
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = r() * size;
    const y = r() * size;
    const len = 6 + r() * 16;
    const a = r() * Math.PI;
    const bend = (r() - 0.5) * 8;
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;
    const w = f1(0.25 + r() * widthMax);
    const op = f1(0.35 + r() * 0.65);
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const sx = x + ox;
        const sy = y + oy;
        if (sx < -30 || sx > size + 30 || sy < -30 || sy > size + 30) continue;
        out.push(
          `<path d="M${f1(sx)} ${f1(sy)}q${f1(dx / 2 + bend)} ${f1(dy / 2 - bend)} ${f1(dx)} ${f1(dy)}" stroke-width="${w}" opacity="${op}"/>`,
        );
      }
    }
  }
  return `<g fill="none" stroke="${stroke}" stroke-linecap="round">${out.join("")}</g>`;
}

const PAPER_TILE = 240;

// Lit noise: a height field lit from the top-left reads as paper tooth.
// The lit result is turned into black (or white) alpha so it composites over
// any card-bg without a blend mode.
function tooth(dark) {
  const matrix = dark
    ? // bright facets → warm-white specks
      "0 0 0 0 1  0 0 0 0 0.96  0 0 0 0 0.88  3.4 0 0 0 -2.5"
    : // dark facets → warm-brown specks
      "0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0 0.1  -3.4 0 0 0 2.95";
  return enc(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${PAPER_TILE}" height="${PAPER_TILE}">
      <filter id="t" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9 1.1" numOctaves="3" seed="7" stitchTiles="stitch" result="n"/>
        <feDiffuseLighting in="n" surfaceScale="1.6" diffuseConstant="1" lighting-color="#fff" result="l">
          <feDistantLight azimuth="235" elevation="58"/>
        </feDiffuseLighting>
        <feColorMatrix in="l" type="matrix" values="${matrix}"/>
      </filter>
      <rect width="100%" height="100%" filter="url(#t)" opacity="${dark ? 0.1 : 0.16}"/>
    </svg>`);
}

// Slow, large-scale mottling: the uneven pulp density you see against a light.
function mottling(dark) {
  const matrix = dark
    ? "0 0 0 0 1  0 0 0 0 0.95  0 0 0 0 0.85  2.2 0 0 0 -1.05"
    : "0 0 0 0 0.45  0 0 0 0 0.32  0 0 0 0 0.15  -2.2 0 0 0 1.25";
  return enc(`
    <svg xmlns="http://www.w3.org/2000/svg" width="480" height="480">
      <filter id="m" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.011 0.016" numOctaves="3" seed="3" stitchTiles="stitch"/>
        <feColorMatrix type="matrix" values="${matrix}"/>
      </filter>
      <rect width="100%" height="100%" filter="url(#m)" opacity="${dark ? 0.045 : 0.14}"/>
    </svg>`);
}

function fibreLayer(dark) {
  const a = dark ? "rgba(245,236,214,0.15)" : "rgba(92,66,34,0.22)";
  const b = dark ? "rgba(245,236,214,0.12)" : "rgba(60,44,24,0.14)";
  return enc(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${PAPER_TILE}" height="${PAPER_TILE}">
      ${fibres(11, 46, PAPER_TILE, a, 0.35)}
      ${fibres(29, 22, PAPER_TILE, b, 0.7)}
    </svg>`);
}

export function paperTexture(dark) {
  return {
    image: [fibreLayer(dark), tooth(dark), mottling(dark)].join(", "),
    size: `${PAPER_TILE}px ${PAPER_TILE}px, ${PAPER_TILE}px ${PAPER_TILE}px, 480px 480px`,
  };
}

// ── Comic ────────────────────────────────────────────────────────────────────

const DOT_TILE = 10;

// 45° lattice: two dots per tile, offset by half a cell.
function dotTile(fill, r) {
  const h = DOT_TILE / 2;
  return enc(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${DOT_TILE}" height="${DOT_TILE}">
      <g fill="${fill}"><circle cx="0" cy="0" r="${r}"/><circle cx="${DOT_TILE}" cy="0" r="${r}"/><circle cx="0" cy="${DOT_TILE}" r="${r}"/><circle cx="${DOT_TILE}" cy="${DOT_TILE}" r="${r}"/><circle cx="${h}" cy="${h}" r="${r}"/></g>
    </svg>`);
}

function newsprint(dark) {
  const matrix = dark
    ? "0 0 0 0 0.96  0 0 0 0 0.9  0 0 0 0 0.76  2.6 0 0 0 -1.7"
    : "0 0 0 0 0.2  0 0 0 0 0.15  0 0 0 0 0.08  -2.6 0 0 0 1.95";
  return enc(`
    <svg xmlns="http://www.w3.org/2000/svg" width="180" height="180">
      <filter id="p" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="2" seed="19" stitchTiles="stitch"/>
        <feColorMatrix type="matrix" values="${matrix}"/>
      </filter>
      <rect width="100%" height="100%" filter="url(#p)" opacity="${dark ? 0.07 : 0.11}"/>
    </svg>`);
}

/**
 * Comic print texture. The dot layers sit under a card-bg gradient that hides
 * them toward the top-left, so the screen-print dots gather in the corner the
 * hard shadow falls toward (bottom-right) and the content area stays clean.
 */
export function comicTexture(dark, bgVar = "--card-bg") {
  const ink = dark ? "rgba(236,226,196,0.30)" : "rgba(17,17,17,0.18)";
  // Second plate, offset ~1.5px: the misregistered colour pass.
  const plate = "rgba(var(--w-accent-rgb),0.22)";
  const fade =
    `linear-gradient(to top left, transparent 0%, transparent 8%, var(${bgVar}) 52%)`;
  return {
    image: [
      newsprint(dark),
      fade,
      dotTile(ink, 1.25),
      dotTile(plate, 1.05),
    ].join(", "),
    size: `180px 180px, 100% 100%, ${DOT_TILE}px ${DOT_TILE}px, ${DOT_TILE}px ${DOT_TILE}px`,
    position: "0 0, 0 0, 0 0, 2px 2px",
  };
}

