import { mono } from '../../theme/mono';
import { TooltipBtn } from "../../components/ui/TooltipBtn";
import { UI_FACE, useFitLayout } from "../../hooks/useFitText";
import { getAQILevel } from "./utils.jsx";
import { conditionText, degrees, nextSentence, nowSentence, quipSentence, shortened } from "./sentences.js";
import { Sky } from "./sky/Sky.jsx";

/**
 * The weather face. Expressive uses it at every size: the card is a window with
 * the sky of the place in it, and the words stand on the glass in white. Minimal
 * uses it in the small sizes, on the card itself with a flat icon in the corner.
 *
 *   18°                          the number at the top
 *
 *                                 nothing here: this is where the sky is
 *
 *   Partly cloudy in Kathmandu    what there is to say, together at the bottom
 *   Light rain in 3 hours
 *   Sunset 5:14 pm   AQI 42
 *
 * The 2x1 strip and the 1x1 tile have one sentence, the tile without the city.
 *
 * Room comes first. The words have quiet sizes that do not grow with every free
 * pixel, and AIR stays open between them and the number. A long sentence takes a
 * second or third line, then smaller type, then room from the number. No word is
 * ever cut off.
 */

// ── Type ─────────────────────────────────────────────────────────────────────

const LINE = { family: UI_FACE, weight: 500, height: Infinity };
const UNBOUND = 9999; // a width that never breaks a line
const NUMBER = { ...LINE, letterSpacing: -0.045, lineHeight: 1, maxLines: 1, min: 22 };
const TEXT = { ...LINE, letterSpacing: -0.005, lineHeight: 1.28 };
const FACT = { ...LINE, lineHeight: 1, maxLines: 1, width: UNBOUND };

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

/** Two lines that break between two sentences, as evenly as they can, or null if one is too long. */
const bySentence = (fit, text, type, width) => {
  let best = null;
  for (const { index } of text.matchAll(/(?<=[.!?]) (?=\S+ )/g)) {
    const lines = [text.slice(0, index), text.slice(index + 1)].map((line) => fit.whole(line, { ...type, maxLines: 1, width }));
    if (!lines.every(Boolean)) continue;
    const widest = Math.max(...lines.map((line) => line.width));
    if (!best || widest < best.width) best = { ...lines[0], text: lines.map((line) => line.text).join("\n"), lines: 2, width: widest };
  }
  return best;
};

/** The same text in the same size and as many lines, with better ends. */
const evenOut = (fit, text, type, set, width) => (set.lines === 2 && bySentence(fit, text, type, width))
  || (endsShort(set) && narrowest(fit, text, type, set.lines, width))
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

const AIR = 18; // least that stays open between the number and the words
const ROW_GAP = 8; // from a baseline to the next cap line
const FACTS_GAP = 13;
const ICON_GAP = 8;

/** The number: as large as it may be, in the height and the width that are left. */
const setNumber = (fit, { temperature, icon }, { width, height }, size) => {
  const em = fit(temperature, { ...at(NUMBER, 100), width: UNBOUND }).width / 100;
  const beside = icon ? width - ICON_GAP - Math.max(18, size * CAP) : width;
  return fit(temperature, { ...at(NUMBER, Math.max(22, Math.min(size, height / CAP, beside / em))), width: UNBOUND });
};

const DOT = 11; // the level dot of .wthr__fact and the space after it

/** The facts in one size, side by side. The spare one only where they all have air. */
const setFacts = (fit, facts, width, scale) => {
  if (!facts.length) return null;
  const ems = new Map(facts.map((fact) => [fact, fit(fact.text, at(FACT, 100)).width / 100]));
  const fits = (list, size, gap) => list.reduce(
    (sum, fact) => sum + ems.get(fact) * size + (fact.level ? DOT : 0),
    gap * (list.length - 1),
  ) <= width;
  const size = Math.min(13, 11.5 * scale);
  if (fits(facts, size, 16)) return { list: facts, size };
  const list = facts.filter((fact) => !fact.spare);
  return { list, size: [size, 11, 10.5].find((one) => fits(list, one, 12)) ?? 10 };
};

const NOW = [[1, 14.5, 13], [2, 14, 13], [2, 13, 12], [3, 12.5, 11]];
const NEXT = [[1, 13, 12], [2, 12.5, 12], [2, 12, 11.5]];

const layOutCard = (content) => (fit, { width, height }) => {
  const scale = Math.min(1.3, Math.max(1, Math.min(width / 190, height / 130)));
  const facts = setFacts(fit, content.facts, width, scale);
  const now = say(fit, content.now, NOW, width, scale) ?? fit(content.now, { ...TEXT, min: 10.5, max: 11, maxLines: 4 });
  const left = height - AIR - inkOf(now) - (facts ? FACTS_GAP + facts.size * CAP : 0);
  // What comes next has to be said. A quip is a bonus: it goes before it crowds the number.
  const tried = say(fit, content.next ?? content.quip, NEXT, width, scale);
  const taken = tried ? ROW_GAP + inkOf(tried) : 0;
  const next = content.next || left - taken >= 40 * CAP ? tried : null;
  const temp = setNumber(fit, content, { width, height: left - (next ? taken : 0) }, 50 * scale);
  const words = inkOf(now) + (next ? taken : 0) + (facts ? FACTS_GAP + facts.size * CAP : 0);
  return { temp, now, next, facts, words };
};

const STRIP = [[1, 14, 12.5], [2, 13, 11.5], [2, 11.5, 11], [3, 11, 10.5]];

const layOutStrip = (content) => (fit, { width, height }) => {
  const scale = Math.min(1.25, Math.max(1, Math.min(width / 190, height / 66)));
  const now = say(fit, content.now, STRIP, width, scale)
    ?? say(fit, shortened(content.now), STRIP, width, scale)
    ?? fit(shortened(content.now), { ...TEXT, min: 10, max: 10.5, maxLines: 3 });
  const air = now.lines > 1 ? 11 : AIR;
  return { temp: setNumber(fit, content, { width, height: height - air - inkOf(now) }, 42 * scale), now, words: inkOf(now) };
};

const TILE = [[1, 13.5, 12], [2, 13, 11.5], [2, 11.5, 10.5]];

const layOutTile = (content) => (fit, { width, height }) => {
  if (width > 160) return layOutStrip(content)(fit, { width, height }); // on very wide screens
  const scale = Math.min(1.2, Math.max(1, Math.min(width / 78, height / 70)));
  const condition = shortened(content.condition);
  const now = say(fit, condition, TILE, width, scale) ?? fit(condition, { ...TEXT, min: 10, max: 11, maxLines: 3 });
  const air = now.lines > 1 ? 12 : AIR;
  return { temp: setNumber(fit, content, { width, height: height - air - inkOf(now) }, 36 * scale), now, words: inkOf(now) };
};

const PADDING = 18; // of the card, for the sky: it is drawn darker behind the letters

const LAYOUTS = { card: layOutCard, strip: layOutStrip, tile: layOutTile };

// ── View ─────────────────────────────────────────────────────────────────────

const Fact = ({ text, level, tooltip, label }) => (
  <TooltipBtn type="button" className="wthr__fact" tooltip={tooltip} aria-label={label}>
    {level && <span className="wthr__dot" style={{ backgroundColor: mono(level.color) }} />}
    {text}
  </TooltipBtn>
);

/** Sun and air. The felt temperature stands in for a missing one, or fills a wide row. */
const listFacts = ({ weather, city, sun, aqi }) => {
  const level = aqi && getAQILevel(aqi.value);
  const air = level && {
    key: "air",
    text: `AQI ${aqi.value}`,
    level,
    tooltip: `${level.label}${aqi.pm25 == null ? "" : `, PM2.5 ${aqi.pm25} μg/m³`}`,
    label: `Air quality: ${level.label}, AQI ${aqi.value}`,
  };
  if (!sun && !air) return [];
  // Without a city the sentence already says it.
  const feels = city && weather.feelsLike != null && {
    key: "feels",
    text: `Feels like ${degrees(weather.feelsLike)}`,
    spare: Boolean(sun && air),
  };
  return [sun && { key: "sun", ...sun }, feels, air].filter(Boolean);
};

/** `height` is the one of the sun (sky/look.js). `icon` takes the place of the sky. */
export const WeatherFace = ({ size, weather, forecast, quip, city, unitLabel, sun, aqi, height, icon }) => {
  const content = {
    temperature: degrees(weather.temperature),
    condition: conditionText(weather.description),
    now: nowSentence(weather, city),
    next: nextSentence(forecast, weather.code),
    quip: quipSentence(quip),
    facts: listFacts({ weather, city, sun, aqi }),
    icon: Boolean(icon),
  };
  const [ref, view] = useFitLayout(LAYOUTS[size](content), [size, JSON.stringify(content)]);
  return (
    <>
      {!icon && (
        <Sky
          code={weather.code}
          height={height}
          gust={weather.windGust ?? 0}
          words={view?.temp && Math.round(view.words + PADDING)}
          right={view?.temp && Math.round(view.temp.width + PADDING)}
          bottom={view?.temp && Math.round(view.temp.fontSize * CAP + PADDING)}
        />
      )}
      <div ref={ref} className={`wthr wthr--${size}${icon ? "" : " wthr--sky"}`}>
        {view?.temp && (
          <>
            <div className="wthr__top" style={{ height: view.temp.fontSize * CAP }}>
              <span className="wthr__temp" aria-hidden="true" style={{ ...view.temp.style, lineHeight: CAP }} data-testid="weather-temp">
                {view.temp.text}
              </span>
              <span className="sr-only">
                {`${weather.temperature} degrees ${unitLabel === "C" ? "Celsius" : "Fahrenheit"}`}
              </span>
              {icon && <span className="wthr__icon">{icon}</span>}
            </div>
            <div className="wthr__said">
              <p
                className="wthr__now"
                style={{ ...view.now.style, marginBlock: `${-above(view.now)}px ${-below(view.now)}px` }}
                title={view.now.shortened ? content.now : undefined}
                data-testid="weather-now"
              >
                {view.now.text}
              </p>
              {view.next && (
                <p
                  className="wthr__next"
                  style={{ ...view.next.style, marginBlock: `${ROW_GAP - above(view.next)}px ${-below(view.next)}px` }}
                  data-testid="weather-next"
                >
                  {view.next.text}
                </p>
              )}
              {view.facts && (
                <div className="wthr__facts" style={{ fontSize: view.facts.size, marginTop: FACTS_GAP }} data-testid="weather-facts">
                  {view.facts.list.map(({ key, spare, ...fact }) => <Fact key={key} {...fact} />)}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
};

/** The same skeleton while the first weather of a place loads. */
export const WeatherFaceSkeleton = ({ size }) => (
  <div className={`wthr wthr--${size} animate-pulse`} aria-hidden="true">
    <span className="wthr__bone" style={{ width: "42%", height: size === "card" ? 36 : 26 }} />
    <div className="wthr__said" style={{ display: "grid", gap: 10 }}>
      <span className="wthr__bone" style={{ width: size === "tile" ? "100%" : "82%", height: 12 }} />
      {size === "card" && <span className="wthr__bone" style={{ width: "60%", height: 10 }} />}
    </div>
  </div>
);
