import { contrast, luminance } from '../utilities/contrast';

/**
 * How much black goes over the accent under white text (the News feed card).
 * 40% is enough for most accents. A very bright one, such as the near white of
 * Mono, needs more until white keeps 5.5 to 1 on it: then the smaller, slightly
 * see-through text on the card still has 4.5 to 1.
 */
const LEAST = 0.4;
const MOST = 0.7;
const WHITE_ON_IT = 5.5;

/** @param {string} hex '#rrggbb' @returns {number} 0.4 to 0.7 */
export const shadeFor = (hex) => {
  const accent = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const readable = (shade) => contrast(1, luminance(accent.map((c) => c * (1 - shade)))) >= WHITE_ON_IT;
  let shade = LEAST;
  while (shade < MOST && !readable(shade)) shade = Math.round((shade + 0.02) * 100) / 100;
  return shade;
};
