import { TooltipBtn } from "../../components/ui/TooltipBtn";
import { WeatherAtmosphere } from "../../components/ui/WeatherAtmosphere.jsx";
import { UI_FACE, useFitLayout } from "../../hooks/useFitText";
import { getAQILevel } from "./utils.jsx";
import { conditionText, degrees, nextSentence, nowSentence, quipSentence, shortened } from "./sentences.js";

/**
 * The weather face: a number, the sky it stands under and what there is to say
 * about it. Expressive uses it at every size, Minimal in the small ones, with its
 * flat icon for the sky. One skeleton:
 *
 *   18°            sky    share the cap line and the baseline
 *   Partly cloudy in Kathmandu
 *   Light rain in 3 hours      two sentences, one size, as large as they fit
 *   Sunset 5:14 pm   AQI 42    on the two edges
 *
 * The 2x1 strip drops what comes next and the facts, and sets the rest side by
 * side once it is wide enough. The 1x1 tile names the city only where one word
 * says the weather, and its sky moves into the empty corner under the degree sign.
 *
 * Sizes follow from the box: sentences first, then the number takes the height
 * they leave, as long as a sky of its own height fits beside it. What is still
 * free is shared by the gaps, which run from baseline to cap line. So the rows
 * reach from edge to edge with even gaps. Nothing is ever cut off.
 */

// ── Type ─────────────────────────────────────────────────────────────────────

const LINE = { family: UI_FACE, weight: 500, height: Infinity };
const UNBOUND = 9999; // a width that never breaks a line
const NUMBER = { ...LINE, letterSpacing: -0.045, lineHeight: 1, maxLines: 1, min: 22 };
const TEXT = { ...LINE, letterSpacing: -0.005, lineHeight: 1.25 };
const FACT = { ...LINE, lineHeight: 1, maxLines: 1, width: UNBOUND };

// Google Sans, in em: height of the capitals, which the digits share, and what a
// line box has above them and below the baseline. Rows are spaced without either.
// Devanagari (the fit gives it more leading) carries its marks above the capitals.
const CAP = 0.716;
const above = ({ lineHeight, fontSize }) => (lineHeight / 2 + 0.34 - (lineHeight < 1.3 ? CAP : 0.88)) * fontSize;
const below = ({ lineHeight, fontSize }) => (lineHeight / 2 - 0.34) * fontSize;

/** From the cap line of the first text to the baseline of the last. */
const inkOf = (...texts) => {
  const set = texts.filter(Boolean);
  const boxes = set.reduce((sum, text) => sum + text.lines * text.lineHeight * text.fontSize, 0);
  return boxes - above(set[0]) - below(set.at(-1));
};

const at = (type, size) => ({ ...type, min: size, max: size });
/** Width in em. The numbers of this face are not all equally wide. */
const emOf = (fit, text) => fit(text, { ...at(NUMBER, 100), width: UNBOUND }).width / 100;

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

const SKY_GAP = 10;
/** The largest number that leaves room for a sky nearly as high as its digits. */
const besideSky = (fit, temperature, width) => (width - SKY_GAP) / (emOf(fit, temperature) + CAP * 1.5 * 0.86);

// ── 2x2 ──────────────────────────────────────────────────────────────────────

const GAP = 15; // least space between two rows

/** How the sentences may break, calmest first: lines of now, lines of next, smallest size. */
const CALM = [[1, 1, 12], [2, 1, 12], [1, 2, 12]];
const BREAKS = [...CALM, [2, 2, 11.5], [3, 1, 11.5], [3, 2, 11]];

/**
 * The sentences in one size, or null when they cannot be read in this height.
 * `widest(text, lines)` is a text as large as the width allows.
 */
const setSentences = (fit, sentences, widest, { width, height }, largest, breaks) => {
  let size = 0;
  let sets;
  for (const [nowLines, nextLines, min] of breaks) {
    const tried = sentences.map((text, i) => widest(text, i ? nextLines : nowLines));
    if (!tried.every(Boolean)) continue;
    const ems = inkOf(...tried.map((set) => ({ ...set, fontSize: 1 })));
    const fitting = Math.min(largest, Math.floor((height / ems) * 2) / 2, ...tried.map((set) => set.fontSize));
    // More lines only where they make the type clearly larger.
    if (fitting < min || fitting <= size * 1.1) continue;
    size = fitting;
    sets = tried;
  }
  if (!sets) return null;
  // A little smaller, where that lets a line end with its sentence.
  const ending = sets.at(-1).lines === 2 && [size, size - 0.5, size - 1]
    .find((smaller) => smaller >= 12 && bySentence(fit, sentences.at(-1), at(TEXT, smaller), width));
  const type = at(TEXT, ending || size);
  return sets.map(({ lines }, i) => (
    evenOut(fit, sentences[i], type, fit(sentences[i], { ...type, maxLines: lines }), width)));
};

const DOT = 11; // the level dot of .wthr__fact and the space after it

/** The facts in one size on the two edges, a spare one between them where it has air. */
const setFacts = (fit, facts, width) => {
  if (!facts.length) return null;
  const ems = new Map(facts.map((fact) => [fact, fit(fact.text, at(FACT, 100)).width / 100]));
  const widthAt = (list, size, gap) => list.reduce(
    (sum, fact) => sum + ems.get(fact) * size + (fact.level ? DOT : 0),
    gap * (list.length - 1),
  );
  const sizes = width > 240 ? [13, 12.5, 12] : [12];
  const airy = sizes.find((size) => widthAt(facts, size, 18) <= width);
  if (airy) return { list: facts, size: airy };
  const list = facts.filter((fact) => !fact.spare);
  return { list, size: [...sizes, 11.5, 11, 10.5].find((size) => widthAt(list, size, 10) <= width) ?? 10 };
};

const layOutCard = ({ temperature, now, next, quip, facts }) => (fit, { width, height }) => {
  const row = setFacts(fit, facts, width);
  const free = height - GAP - (row ? row.size * CAP + GAP : 0);
  const largest = row ? Math.min(18, Math.max(16, 10.5 + width * 0.028)) : Math.min(21, Math.max(18, 10.5 + width * 0.04));
  const known = new Map();
  const widest = (text, maxLines) => {
    const key = maxLines + text;
    if (!known.has(key)) known.set(key, fit.whole(text, { ...TEXT, min: 11, max: largest + 2, maxLines }));
    return known.get(key);
  };
  const say = (number, sentences, breaks = BREAKS) => sentences.every(Boolean) && setSentences(
    fit, sentences, widest, { width, height: free - number * CAP }, sentences.length > 1 ? largest : largest + 2, breaks);
  // A quip is a bonus: it goes before it crowds the number or makes the words small.
  const said = (next
    ? say(64, [now, next]) || say(56, [now, next]) || say(48, [now, next])
    : say(64, [now, quip], CALM) || say(56, [now, quip], CALM))
    || say(56, [now], CALM) || say(56, [now]) || say(48, [now])
    || [fit(now, { ...TEXT, min: 11, max: 12, height: free - 40 * CAP })];
  const temp = fit(temperature, {
    ...NUMBER,
    max: Math.min(row ? 80 : 92, besideSky(fit, temperature, width), (free - inkOf(...said)) / CAP),
  });
  return { temp, now: said[0], next: said[1], row };
};

// ── 2x1 ──────────────────────────────────────────────────────────────────────

const STRIP_GAP = 13;
const COLUMN_GAP = 14;
/** The sentence under the number, best first: lines, largest and smallest size. */
const ROWS = [[1, 17, 12], [2, 13.5, 10.5], [3, 12, 10.5]];
/** Beside it, lines and size: a normal one, and one that needs two lines anyway. */
const COLUMNS = [[2, 20], [2, 18], [2, 16], [2, 14.5]];
const LONG_COLUMNS = [[2, 14.5], [2, 13], [3, 13], [3, 12]];

/** The whole sentence in as few lines as it can be read in, no word of it left alone. */
const setUnder = (fit, now, { width, height }) => {
  for (const [maxLines, max, min] of ROWS) {
    const type = { ...TEXT, lineHeight: maxLines > 1 ? 1.2 : 1.25, maxLines };
    for (const text of [now, shortened(now)]) {
      let set = fit.whole(text, { ...type, min, max });
      if (!set) continue;
      // The number comes first: several lines get smaller before it does.
      while (set.fontSize > 12 && (height - STRIP_GAP - inkOf(set)) / CAP < 40) set = fit(text, at(type, set.fontSize - 0.5));
      return evenOut(fit, text, at(type, set.fontSize), set, width);
    }
  }
  return fit(shortened(now), { ...TEXT, lineHeight: 1.2, min: 10, max: 10.5, maxLines: 3 });
};

const layOutStrip = ({ temperature, now }) => (fit, { width, height }) => {
  const said = setUnder(fit, now, { width, height });
  const stacked = Math.min(besideSky(fit, temperature, width), (height - STRIP_GAP - inkOf(said)) / CAP);

  // Side by side, where that lets the number grow a good deal: the sentence in a
  // column no higher than the digits, as large as it can be.
  const topEm = emOf(fit, temperature) + CAP * 1.5; // the number and its sky
  const room = width - 2 * COLUMN_GAP - stacked * 1.15 * topEm;
  for (const [lines, size] of room < 40 ? [] : said.lines > 1 ? LONG_COLUMNS : COLUMNS) {
    const column = narrowest(fit, now, at(TEXT, size), lines, room);
    const beside = column && (width - column.width - 2 * COLUMN_GAP) / topEm;
    if (column && inkOf(column) <= beside * CAP) {
      return { temp: fit(temperature, at(NUMBER, Math.min(height / CAP, beside))), now: column, inline: true };
    }
  }
  return { temp: fit(temperature, { ...NUMBER, max: stacked }), now: said };
};

// ── 1x1 ──────────────────────────────────────────────────────────────────────

const TILE_GAP = 11;
/** The sky under the degree sign, in em of the number: beside the digits, up from the baseline. */
const NEST = { gap: 0.04, width: 0.6, height: 0.4 };

const layOutTile = (content) => (fit, { width, height }) => {
  if (width > 160) return layOutStrip(content)(fit, { width, height }); // on very wide screens
  const { temperature } = content;
  const condition = shortened(content.condition);
  const inLines = (maxLines, text) => fit.whole(text, { ...TEXT, lineHeight: 1.15, min: 11.5, max: 16, maxLines });
  const digits = emOf(fit, temperature.slice(0, -1)) + NEST.gap;
  const widest = width / (digits + NEST.width);
  // On one line, unless that leaves a hole between it and the number. The second
  // word fills it, or the city if there is none.
  const one = inLines(1, condition);
  const hole = one && height - widest * CAP - inkOf(one) >= 30;
  const now = (hole || !one) ? inLines(2, /\s/.test(condition) ? condition : shortened(content.now)) ?? one : one;
  const said = now ?? fit(condition, { ...TEXT, lineHeight: 1.15, min: 10, max: 13, maxLines: 3 });
  const size = Math.min(widest, (height - TILE_GAP - inkOf(said)) / CAP);
  const left = digits * size;
  return {
    temp: fit(temperature, { ...at(NUMBER, size), width: UNBOUND }),
    now: said,
    nest: { left, width: width - left, height: NEST.height * size },
  };
};

const LAYOUTS = { card: layOutCard, strip: layOutStrip, tile: layOutTile };

// ── View ─────────────────────────────────────────────────────────────────────

const Fact = ({ text, level, tooltip, label }) => (
  <TooltipBtn type="button" className="wthr__fact" tooltip={tooltip} aria-label={label}>
    {level && <span className="wthr__dot" style={{ backgroundColor: level.color }} />}
    {text}
  </TooltipBtn>
);

/** Sun and air on the edges. The felt temperature stands in for a missing one, or fills a wide row. */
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

const Said = ({ now, next, full }) => (
  <div className="wthr__said">
    <p
      className="wthr__now"
      style={{ ...now.style, marginTop: -above(now), marginBottom: next ? 0 : -below(now) }}
      title={now.shortened ? full : undefined}
      data-testid="weather-now"
    >
      {now.text}
    </p>
    {next && (
      <p className="wthr__next" style={{ ...next.style, marginBottom: -below(next) }} data-testid="weather-next">
        {next.text}
      </p>
    )}
  </div>
);

export const WeatherFace = ({ size, weather, forecast, quip, city, unitLabel, sun, aqi, icon }) => {
  const content = {
    temperature: degrees(weather.temperature),
    condition: conditionText(weather.description),
    now: nowSentence(weather, city),
    next: nextSentence(forecast, weather.code),
    quip: quipSentence(quip),
    facts: listFacts({ weather, city, sun, aqi }),
  };
  const [ref, view] = useFitLayout(LAYOUTS[size](content), [size, JSON.stringify(content)]);
  const said = view?.now && <Said now={view.now} next={view.next} full={content.now} />;
  return (
    <div ref={ref} className={`wthr wthr--${size}`}>
      {view?.temp && (
        <>
          <div
            className={`wthr__top${view.nest ? " wthr__top--nest" : ""}${view.inline ? " wthr__top--inline" : ""}`}
            style={{ height: view.temp.fontSize * CAP }}
          >
            <span className="wthr__temp" aria-hidden="true" style={{ ...view.temp.style, lineHeight: CAP }} data-testid="weather-temp">
              {view.temp.text}
            </span>
            <span className="sr-only">
              {`${weather.temperature} degrees ${unitLabel === "C" ? "Celsius" : "Fahrenheit"}`}
            </span>
            {view.inline && said}
            <div className="wthr__sky" style={view.nest}>
              {icon ?? <WeatherAtmosphere weatherCode={weather.code} isDay={weather.isDay} windGust={weather.windGust ?? 0} />}
            </div>
          </div>
          {!view.inline && said}
          {view.row && (
            <div className="wthr__facts" style={{ fontSize: view.row.size }} data-testid="weather-facts">
              {view.row.list.map(({ key, spare, ...fact }) => <Fact key={key} {...fact} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
};

/** The same skeleton while the first weather of a place loads. */
export const WeatherFaceSkeleton = ({ size }) => (
  <div className={`wthr wthr--${size} animate-pulse`} aria-hidden="true">
    <div className="wthr__top" style={{ height: size === "card" ? 50 : 34 }}>
      <span className="wthr__bone" style={{ width: "42%", height: "100%" }} />
      <span className="wthr__bone" style={{ width: "34%", height: "100%", marginLeft: "auto" }} />
    </div>
    {size === "card" && <span className="wthr__bone" style={{ width: "86%", height: 30 }} />}
    <span className="wthr__bone" style={{ width: "100%", height: size === "card" ? 10 : 14 }} />
  </div>
);
