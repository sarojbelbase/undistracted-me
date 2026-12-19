/**
 * paper-texture-svg.mjs: the SVG source of the paper grain, kept for
 * regenerating the bitmap tiles in public/textures/ (run
 * scripts/make-paper-texture.mjs). The app itself never builds or paints
 * these SVGs any more: SVG data-URIs with <filter> cost 35 to 56 MB of
 * renderer memory per Dashboard tab (perf audit F2).
 *
 * Layers, top to bottom: hand-placed fibres (240 px), lit noise "tooth"
 * (240 px) and slow mottling (480 px). paperTileSvg(dark) composes all three
 * into one seamless 480 px tile.
 */

// Deterministic PRNG so the fibre layout is identical on every run.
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

const TILE = 240;

// Lit noise: a height field lit from the top-left reads as paper tooth.
export function toothSvg(dark) {
  const matrix = dark
    ? "0 0 0 0 1  0 0 0 0 0.96  0 0 0 0 0.88  3.4 0 0 0 -2.5"
    : "0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0 0.1  -3.4 0 0 0 2.95";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}">
      <filter id="t" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9 1.1" numOctaves="3" seed="7" stitchTiles="stitch" result="n"/>
        <feDiffuseLighting in="n" surfaceScale="1.6" diffuseConstant="1" lighting-color="#fff" result="l">
          <feDistantLight azimuth="235" elevation="58"/>
        </feDiffuseLighting>
        <feColorMatrix in="l" type="matrix" values="${matrix}"/>
      </filter>
      <rect width="100%" height="100%" filter="url(#t)" opacity="${dark ? 0.04 : 0.065}"/>
    </svg>`;
}

// Slow, large-scale mottling: the uneven pulp density you see against a light.
export function mottlingSvg(dark) {
  const matrix = dark
    ? "0 0 0 0 1  0 0 0 0 0.95  0 0 0 0 0.85  2.2 0 0 0 -1.05"
    : "0 0 0 0 0.45  0 0 0 0 0.32  0 0 0 0 0.15  -2.2 0 0 0 1.25";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480">
      <filter id="m" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.011 0.016" numOctaves="3" seed="3" stitchTiles="stitch"/>
        <feColorMatrix type="matrix" values="${matrix}"/>
      </filter>
      <rect width="100%" height="100%" filter="url(#m)" opacity="${dark ? 0.018 : 0.055}"/>
    </svg>`;
}

export function fibreSvg(dark) {
  const a = dark ? "rgba(245,236,214,0.06)" : "rgba(92,66,34,0.09)";
  const b = dark ? "rgba(245,236,214,0.05)" : "rgba(60,44,24,0.06)";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}">
      ${fibres(11, 46, TILE, a, 0.35)}
      ${fibres(29, 22, TILE, b, 0.7)}
    </svg>`;
}

const dataUri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

/** One seamless 480 px tile: mottling at the bottom, then tooth, then fibres. */
export function paperTileSvg(dark) {
  const at = [
    [0, 0],
    [TILE, 0],
    [0, TILE],
    [TILE, TILE],
  ];
  const tile = (svg) =>
    at.map(([x, y]) => `<image x="${x}" y="${y}" width="${TILE}" height="${TILE}" href="${dataUri(svg)}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480">
    <image x="0" y="0" width="480" height="480" href="${dataUri(mottlingSvg(dark))}"/>
    ${tile(toothSvg(dark))}
    ${tile(fibreSvg(dark))}
  </svg>`;
}

