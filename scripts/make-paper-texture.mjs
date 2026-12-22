/**
 * make-paper-texture.mjs: render the paper grain SVG (paper-texture-svg.mjs)
 * into the bitmap tiles the app paints: public/textures/paper-light.png and
 * paper-dark.png (480 px, seamless).
 *
 * The renderer is not a project dependency. Run it from a scratch folder:
 *   mkdir -p /tmp/tex && (cd /tmp/tex && bun add @resvg/resvg-js)
 *   NODE_PATH=/tmp/tex/node_modules bun scripts/make-paper-texture.mjs
 * then convert to lossless WebP (any tool), for example with Pillow:
 *   python3 -c "from PIL import Image; [Image.open(f'public/textures/paper-{t}.png').save(f'public/textures/paper-{t}.webp', 'WEBP', lossless=True, method=6) for t in ('light','dark')]"
 * and delete the PNGs.
 *
 * To make the grain subtler, lower the opacity values in paper-texture-svg.mjs
 * and regenerate: never fade it with CSS opacity on the surface.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { paperTileSvg } from "./paper-texture-svg.mjs";

const require = createRequire(import.meta.url);
let Resvg;
try {
  ({ Resvg } = require("@resvg/resvg-js"));
} catch {
  console.error("Install @resvg/resvg-js in a scratch folder first (see the header of this file).");
  process.exit(1);
}

mkdirSync("public/textures", { recursive: true });
const tiles = [
  ["paper-light", paperTileSvg(false)],
  ["paper-dark", paperTileSvg(true)],
];
for (const [name, svg] of tiles) {
  const png = new Resvg(svg, { background: "rgba(0,0,0,0)" }).render().asPng();
  writeFileSync(`public/textures/${name}.png`, png);
  console.log(`public/textures/${name}.png`, png.length, "bytes");
}
