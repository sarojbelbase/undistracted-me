import { UI_FACE, useFitLayout } from "../../hooks/useFitText";
import { conditionText, degrees, nowSentence, shortened } from "./sentences.js";

/**
 * The Minimal style in the small sizes: the number at the top, a flat icon in
 * the corner and the sky in words at the bottom.
 *
 *   18°                    (icon)
 *
 *   Partly cloudy in Kathmandu      the 1x1 tile leaves out the city
 *
 * The two fill the card, with AIR between them. A long sentence takes a second or
 * third line, then smaller type, then room from the number. No word is ever cut
 * off. Without degrees the icon stands alone at the top.
 */

// ── Type ─────────────────────────────────────────────────────────────────────

const LINE = { family: UI_FACE, weight: 500, height: Infinity };
const UNBOUND = 9999; // a width that never breaks a line
const NUMBER = { ...LINE, letterSpacing: -0.045, lineHeight: 1, maxLines: 1, min: 22 };
const TEXT = { ...LINE, letterSpacing: -0.005, lineHeight: 1.28 };

// Google Sans, in em: height of the capitals, which the digits share, and what a
// line box has above them and below the baseline. Rows are spaced without either.
// Devanagari (the fit gives it more leading) carries its marks above the capitals.
const CAP = 0.716;
const above = ({ lineHeight, fontSize }) => (lineHeight / 2 + 0.34 - (lineHeight < 1.3 ? CAP : 0.88)) * fontSize;
const below = ({ lineHeight, fontSize }) => (lineHeight / 2 - 0.34) * fontSize;

/** From the cap line of a text to its last baseline. */
const inkOf = (set) => set.lines * set.lineHeight * set.fontSize - above(set) - below(set);

const at = (type, size) => ({ ...type, min: size, max: size });

/** The text in the narrowest column of so many lines: even lines, no word left alone or split. */
const narrowest = (fit, text, type, maxLines, width) => {
  const within = (limit) => {
    const set = fit.whole(text, { ...type, maxLines, width: limit });
    return set?.split ? null : set;
  };
  let found = within(width);
  if (!found || maxLines === 1) return found;
  // A column is never narrower than its share of the whole line.
  let low = fit(text, { ...type, maxLines: 1, width: UNBOUND }).width / maxLines - type.max / 2;
  while (found.width - low > 1) {
    const middle = (low + found.width) / 2;
    const set = within(middle);
    if (set) found = set;
    else low = middle;
  }
  return found;
};

/** The last of several lines is a single word, or less than half as long as a line is on average. */
const endsShort = ({ text, lines }) => {
  const last = text.split("\n").at(-1);
  return lines > 1 && (!/\s/.test(last) || last.length < text.length / lines / 2);
};

/** The same text in the same size and as many lines, with better ends. */
const evenOut = (fit, text, type, set, width) => (endsShort(set) && narrowest(fit, text, type, set.lines, width))
  || set;

/** A sentence in the first of these [lines, largest, smallest] that holds all of it, or null. */
const say = (fit, text, ways, width, scale = 1) => {
  for (const [maxLines, max, min] of ways) {
    const set = fit.whole(text, { ...TEXT, min, max: max * scale, maxLines });
    if (set && !set.split) return evenOut(fit, text, at(TEXT, set.fontSize), set, width);
  }
  return null;
};

// ── Layouts ──────────────────────────────────────────────────────────────────

const AIR = 14; // least that stays open between the number and the words
const ICON_GAP = 8;

/** The number: as large as it may be, in the height and the width that are left. */
const setNumber = (fit, temperature, { width, height }, size) => {
  if (!temperature) return { text: "", fontSize: Math.min(size, height / CAP) };
  const em = fit(temperature, { ...at(NUMBER, 100), width: UNBOUND }).width / 100;
  const beside = width - ICON_GAP - Math.max(18, size * CAP);
  return fit(temperature, { ...at(NUMBER, Math.max(22, Math.min(size, height / CAP, beside / em))), width: UNBOUND });
};

const STRIP = [[1, 15.5, 12.5], [2, 14, 11.5], [2, 11.5, 11], [3, 11, 10.5]];

const layOutStrip = (content) => (fit, { width, height }) => {
  const scale = Math.min(1.25, Math.max(1, Math.min(width / 190, height / 66)));
  const now = say(fit, content.now, STRIP, width, scale)
    ?? say(fit, shortened(content.now), STRIP, width, scale)
    ?? fit(shortened(content.now), { ...TEXT, min: 10, max: 10.5, maxLines: 3 });
  const air = now.lines > 1 ? 10 : AIR;
  return { temp: setNumber(fit, content.temperature, { width, height: height - air - inkOf(now) }, 50 * scale), now };
};

const TILE = [[1, 15, 12], [2, 14, 11.5], [2, 11.5, 10.5]];

const layOutTile = (content) => (fit, { width, height }) => {
  if (width > 160) return layOutStrip(content)(fit, { width, height }); // on very wide screens
  const scale = Math.min(1.2, Math.max(1, Math.min(width / 78, height / 70)));
  const condition = shortened(content.condition);
  const now = say(fit, condition, TILE, width, scale) ?? fit(condition, { ...TEXT, min: 10, max: 11, maxLines: 3 });
  const air = now.lines > 1 ? 9 : AIR;
  return { temp: setNumber(fit, content.temperature, { width, height: height - air - inkOf(now) }, 44 * scale), now };
};

const LAYOUTS = { strip: layOutStrip, tile: layOutTile };

// ── View ─────────────────────────────────────────────────────────────────────

export const WeatherFace = ({ size, weather, city, unitLabel, icon }) => {
  const content = {
    temperature: weather.temperature == null ? "" : degrees(weather.temperature),
    condition: conditionText(weather.description) || nowSentence(weather),
    now: nowSentence(weather, city),
  };
  const [ref, view] = useFitLayout(LAYOUTS[size](content), [size, JSON.stringify(content)]);
  return (
    <div ref={ref} className={`wthr wthr--${size}`}>
      {view?.temp && (
        <>
          <div className="wthr__top" style={{ height: view.temp.fontSize * CAP }}>
            {view.temp.text && (
              <>
                <span className="wthr__temp" aria-hidden="true" style={{ ...view.temp.style, lineHeight: CAP }} data-testid="weather-temp">
                  {view.temp.text}
                </span>
                <span className="sr-only">
                  {`${weather.temperature} degrees ${unitLabel === "C" ? "Celsius" : "Fahrenheit"}`}
                </span>
              </>
            )}
            <span className="wthr__icon">{icon}</span>
          </div>
          <p
            className="wthr__now"
            style={{ ...view.now.style, marginBlock: `${-above(view.now)}px ${-below(view.now)}px` }}
            title={view.now.shortened ? content.now : undefined}
            data-testid="weather-now"
          >
            {view.now.text}
          </p>
        </>
      )}
    </div>
  );
};

/** The same skeleton while the first weather of a place loads. */
export const WeatherFaceSkeleton = ({ size }) => (
  <div className={`wthr wthr--${size} animate-pulse`} aria-hidden="true">
    <span className="wthr__bone" style={{ width: "42%", height: 26 }} />
    <span className="wthr__bone" style={{ width: size === "tile" ? "100%" : "82%", height: 12 }} />
  </div>
);
