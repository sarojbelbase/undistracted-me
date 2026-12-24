/**
 * make-pen-frames.mjs: draws the pen edges of buttons, fields, menus and
 * dialogs, plus the small marks (tick, loop, strike, highlighter), once and
 * ahead of time. Cards are drawn in the app at their own size (app/pen).
 *
 *   node scripts/make-pen-frames.mjs
 *
 * It writes app/styles/_pen-frames.scss. The shapes are the same in light and
 * dark: _paper.scss picks the ink when it includes the mixins.
 */
import { writeFileSync } from 'node:fs';
import { box, loop, makeRandom, rule, strike, swipe, tick } from '../app/pen/pen.js';

const N = [1, 2, 3];
const shapes = [
  // name, width, height, path, stretch
  ...N.map((i) => [`box-${i}`, 112, 40, box(112, 40, `box${i}`, { inset: 0.4, radius: 7, width: 1.35, wander: 0.5, step: 4 })]),
  ...N.map((i) => [`round-${i}`, 64, 36, box(64, 36, `round${i}`, { inset: 0.4, radius: 17, width: 1.35, wander: 0.35, step: 3 })]),
  ['pill', 160, 54, box(160, 54, 'pill', { inset: 0.4, radius: 26, width: 1.5, wander: 0.5, step: 5 })],
  ...[1, 2].map((i) => [`sheet-${i}`, 240, 180, box(240, 180, `sheet${i}`, { inset: 0.4, radius: 9, width: 1.5, wander: 0.6, step: 7 })]),
  ...[1, 2].map((i) => [`rule-${i}`, 200, 3, rule(200, 1.5, `rule${i}`, { width: 1, step: 8, press: 0.4 }), true]),
  ...N.map((i) => [`check-${i}`, 18, 18, box(18, 18, `check${i}`, { inset: 0.6, radius: 3.2, width: 1.5, wander: 0.45, step: 2.5 })]),
  ['switch', 36, 20, box(36, 20, 'switch', { inset: 0.4, radius: 9.6, width: 1.3, wander: 0.3, step: 2.5 })],
  ...N.map((i) => [`dot-${i}`, 12, 12, loop(6, 6, 4.9, 4.8, `dot${i}`, { width: 1.1, turns: 1.06, press: 0.3 })]),
  ...N.map((i) => [`ring-${i}`, 28, 28, loop(14, 14, 12.6, 12.4, `ring${i}`, { width: 1.15, turns: 1.09, press: 0.35 })]),
  ...[1, 2].map((i) => [`strike-${i}`, 120, 8, strike(120, 4, `strike${i}`, { width: 1.3, step: 7 }), true]),
];
// Marks that take their color from the theme: used as a mask or a clip path.
const masks = [
  ['loop', 40, 40, loop(20, 20, 17, 15.8, 'loop1', { width: 2, turns: 1.16, press: 0.45, wander: 0.7 })],
  ['loop-small', 14, 14, loop(7, 7, 6, 5.7, 'loop2', { width: 1.25, turns: 1.12, press: 0.35 })],
  ['tick', 16, 16, tick(16, 'tick', { width: 2.3 })],
  ['swipe', 120, 20, swipe(120, 20, 'swipe1', { rough: 1.1, slant: 0.12 }), true],
];
const highlighter = swipe(90, 18, 'highlighter', { rough: 1, slant: 0.1 });

/** The uneven edge of a marker fill, as a clip path that fits any size. */
function markerEdge(seed) {
  const random = makeRandom(seed);
  const near = (max) => `${(random() * max).toFixed(1)}px`;
  const far = (max) => `calc(100% - ${near(max)})`;
  const along = [0, 14, 31, 52, 73, 88, 100];
  const top = along.map((x) => (x === 0 ? `3px ${near(1)}` : x === 100 ? `calc(100% - 3px) ${near(1)}` : `${x}% ${near(1.3)}`));
  const bottom = along.toReversed().map((x) => (x === 0 ? `3px ${far(1)}` : x === 100 ? `calc(100% - 4px) ${far(1)}` : `${x}% ${far(1.3)}`));
  const right = [`${far(0.8)} 3px`, `${far(1.2)} 48%`, `${far(0.8)} calc(100% - 4px)`];
  const left = [`${near(0.8)} calc(100% - 3px)`, `${near(1.2)} 55%`, `${near(0.8)} 4px`];
  return `polygon(${[...top, ...right, ...bottom, ...left].join(', ')})`;
}

const file = `// Written by scripts/make-pen-frames.mjs: change the shapes there and run it.
@use 'sass:string';

@function -svg($w, $h, $d, $stretch: false, $ink: '000', $strength: 1) {
  $fit: '';
  @if $stretch {
    $fit: " preserveAspectRatio='none'";
  }
  @return string.unquote("url(\\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='#{$w}' height='#{$h}' viewBox='0 0 #{$w}0 #{$h}0'#{$fit}%3E%3Cpath fill='%23#{$ink}' fill-opacity='#{$strength}' d='#{$d}'/%3E%3C/svg%3E\\")");
}

// Edges and pencil marks. $ink is a hex color without the hash, $edge the
// strength of the edges and $pencil the strength of a ruled line.
@mixin frames($ink, $edge, $pencil) {
${shapes.map(([name, w, h, d, stretch]) => `  --pen-${name}: #{-svg(${w}, ${h}, '${d}', ${!!stretch}, $ink, ${/^(rule|ring)/.test(name) ? '$pencil' : '$edge'})};`).join('\n')}
}

// Straight borders again, for strong contrast and forced colors.
@mixin plain {
${shapes.filter(([name]) => /^(box|round|pill|sheet|rule|ring|check)/.test(name)).map(([name]) => `  --pen-${name}: none;`).join('\n')}
}

// Marks that take the color of the element: a mask, a clip path or a path().
@mixin marks {
${masks.map(([name, w, h, d, stretch]) => `  --pen-${name}: #{-svg(${w}, ${h}, '${d}', ${!!stretch})};`).join('\n')}
${N.map((i) => `  --pen-marker-${i}: ${markerEdge(`marker${i}`)};`).join('\n')}
}

// One swipe of a highlighter, stretched over the words it marks.
@mixin highlighter($color, $strength: 1) {
  --pen-highlight: #{-svg(90, 18, '${highlighter}', true, $color, $strength)};
}

// For the d property of a path in a 16 x 16 icon.
$tick: '${tick(16, 'tick', { width: 2.3 })}';
`;
writeFileSync('app/styles/_pen-frames.scss', file);
console.log('app/styles/_pen-frames.scss', file.length, 'bytes');
