import { mono } from '../../theme/mono';
import { TooltipBtn } from "../../components/ui/TooltipBtn";
import { UI_FACE, useFitLayout } from "../../hooks/useFitText";
import { getAQILevel, weatherIcon } from "./utils.jsx";
import { NBSP, sentence, spoken } from "./sentences.js";
import { Sky } from "./sky/Sky.jsx";

/**
 * The Expressive face: the whole weather in one sentence, all of it in one size,
 * over the moving sky of the place.
 *
 *   24° now                 facts are bright, the words between them quiet
 *   in New York
 *   feels 18°
 *   (icon) rain next
 *   2 hrs
 *
 *   Sunset 5:14 pm   AQI 42      if they are switched on, small at the bottom
 *
 * The type is as large as the card allows. The sky gets the place of every line:
 * it is dark behind the letters and bright where there are none.
 */

const TYPE = { family: UI_FACE, weight: 700, letterSpacing: -0.02, lineHeight: 1.16 };
const FACT = { family: UI_FACE, weight: 500, lineHeight: 1 };

// Google Sans, in em: height of the capitals, which the digits share, and what a
// line box has above them and below the baseline.
const CAP = 0.716;
const above = ({ lineHeight, fontSize }) => (lineHeight / 2 + 0.34 - (lineHeight < 1.3 ? CAP : 0.88)) * fontSize;
const below = ({ lineHeight, fontSize }) => (lineHeight / 2 - 0.34) * fontSize;

/** One line at one size: how wide it is. */
const WIDE = { maxLines: 1, height: Infinity, width: 9999 };
const at = (type, size) => ({ ...type, min: size, max: size });

// ── The sentence ─────────────────────────────────────────────────────────────

/** Two digits wide, and no line breaks at it: it keeps the room of the icon. */
const ICON = "\u2007\u2007";

/**
 * The parts as one text, and for every letter of it the part it is from. `tied`
 * is the same with every fact kept on one line.
 */
const join = (parts) => {
  let text = "";
  let tied = "";
  const from = [];
  parts.forEach((part, i) => {
    const gap = i === 0 ? "" : parts[i - 1].glue ? NBSP : " ";
    const piece = gap + (part.text ?? ICON);
    text += piece;
    tied += gap + (part.fact ? part.text.replaceAll(" ", NBSP) : part.text ?? ICON);
    for (let n = 0; n < piece.length; n += 1) from.push(part);
  });
  return { text, tied, from };
};

/** The set lines with their parts again: [[{ part, text }, ...], ...]. */
const linesOf = (set, { text, from }) => {
  let i = 0;
  let line = [];
  const lines = [line];
  for (const letter of set) {
    const part = from[Math.min(i, from.length - 1)];
    if (letter === "\n") {
      if (text[i] === " " || text[i] === NBSP) i += 1;
      line = [];
      lines.push(line);
      continue;
    }
    const last = line.at(-1);
    if (last?.part === part) last.text += letter;
    else line.push({ part, text: letter });
    if (letter === text[i] || (letter === NBSP && text[i] === " ")) i += 1; // otherwise a hyphen that the fit put into a long word
  }
  return lines;
};

// ── Layout ───────────────────────────────────────────────────────────────────

const PADDING = { card: [18, 19], strip: [18, 17], tile: [14, 14] }; // left and top, as in _weather.scss
const LARGEST = { card: 29, strip: 25, tile: 22 };
const DESIGN = { card: [190, 130], strip: [190, 66], tile: [78, 70] };
const FACTS_GAP = 14;
const DOT = 11; // the level dot and the space after it

/** Sun and air in one size, side by side. */
const setFacts = (fit, facts, width, scale) => {
  if (!facts.length) return null;
  const ems = facts.map((fact) => fit(fact.text, { ...at(FACT, 100), ...WIDE }).width / 100);
  const wide = (size, gap) => ems.reduce((sum, em, i) => sum + em * size + (facts[i].level ? DOT : 0), gap * (facts.length - 1));
  const largest = Math.min(13, 11.5 * scale);
  const size = [largest, 11, 10.5].find((one) => wide(one, 14) <= width) ?? 10;
  return { list: facts, size, width: wide(size, 14) };
};

const layOut = (size, said, facts) => (fit, { width, height }) => {
  const [across, down] = DESIGN[size];
  const scale = Math.min(1.4, Math.max(1, Math.min(width / across, height / down)));
  const foot = setFacts(fit, facts, width, scale);
  const room = height - (foot ? FACTS_GAP + foot.size * CAP : 0);
  const type = { ...TYPE, max: LARGEST[size] * scale, height: room };
  const whole = (text, min) => {
    const set = fit.whole(text, { ...type, min });
    return set?.split ? null : set;
  };
  // "partly cloudy" stays on one line where that costs little.
  const loose = whole(said.text, 10.5) ?? fit(said.text, { ...type, min: 10 });
  const tied = whole(said.tied, 10.5);
  let set = tied && tied.fontSize > loose?.fontSize * 0.86 ? tied : loose;
  if (!set) return null;
  // What comes next starts a line of its own, if there is a line for it.
  const now = set.text.replaceAll("\n", " ").split(` ${ICON}`)[0];
  const next = set.text.replaceAll("\n", " ").slice(now.length + 1);
  const halves = [now, next].map((text) => fit.whole(text, at({ ...type, height: Infinity }, set.fontSize)));
  if (halves[0] && halves[1] && !set.split && !set.shortened && halves[0].lines + halves[1].lines === set.lines) {
    set = { ...set, text: `${halves[0].text}\n${halves[1].text}` };
  }

  // Where the letters are, for the sky: right, top and bottom of every line.
  const [left, top] = PADDING[size];
  const step = set.lineHeight * set.fontSize;
  const places = set.text.split("\n").map((line, i) => {
    const y = top + i * step;
    return [left + fit(line, { ...at(TYPE, set.fontSize), ...WIDE }).width, y, y + set.fontSize * 0.9];
  });
  if (foot) places.push([left + foot.width, top + height - foot.size, top + height]);
  const icon = fit(ICON, { ...at(TYPE, 100), ...WIDE }).width / 100;
  return { set, foot, icon, lines: linesOf(set.text, said), places: places.map((place) => place.map(Math.round)) };
};

// ── View ─────────────────────────────────────────────────────────────────────

const Fact = ({ text, level, tooltip, label }) => (
  <TooltipBtn type="button" className="wthr__fact" tooltip={tooltip} aria-label={label}>
    {level && <span className="wthr__dot" style={{ backgroundColor: mono(level.color) }} />}
    {text}
  </TooltipBtn>
);

const airFact = (aqi) => {
  const level = aqi && getAQILevel(aqi.value);
  return level && {
    key: "air",
    text: `AQI ${aqi.value}`,
    level,
    tooltip: `${level.label}${aqi.pm25 == null ? "" : `, PM2.5 ${aqi.pm25} μg/m³`}`,
    label: `Air quality: ${level.label}, AQI ${aqi.value}`,
  };
};

/** The words of one part. The icon stands in the room its two digits kept. */
const Piece = ({ part, text, isDay, icon }) => {
  if (part.code === undefined) return <span className={part.fact ? "wthr__is" : undefined}>{text}</span>;
  const Icon = weatherIcon(part.code, isDay);
  const gap = text.startsWith(" ") ? " " : "";
  return (
    <>
      {gap}
      <span className="wthr__glyph" style={{ width: `${icon}em` }}><Icon size="1.12em" /></span>
    </>
  );
};

/** `height` is the one of the sun and `tint` the colors of a card that has its own (sky/look.js). */
export const WeatherSentence = ({ size, weather, forecast, city, unitLabel, sun, aqi, height, tint }) => {
  const content = { weather, forecast, city };
  const parts = sentence(content, size);
  const facts = size === "card" ? [sun && { key: "sun", ...sun }, airFact(aqi)].filter(Boolean) : [];
  const [ref, view] = useFitLayout(layOut(size, join(parts), facts), [size, JSON.stringify([parts, facts])]);
  return (
    <>
      <Sky code={weather.code} height={height} gust={weather.windGust ?? 0} lines={view?.places} tint={tint} />
      <div ref={ref} className={`wthr wthr--${size}${tint ? "" : " wthr--sky"}`}>
        {view && (
          <>
            <p className="sr-only">{spoken(content, unitLabel)}</p>
            <p
              className="wthr__say"
              style={{ ...view.set.style, marginBlock: `${-above(view.set)}px ${-below(view.set)}px` }}
              aria-hidden="true"
              data-testid="weather-sentence"
            >
              {view.lines.map((line, i) => (
                <span key={i} className="wthr__line">
                  {line.map((piece, n) => <Piece key={n} {...piece} isDay={weather.isDay} icon={view.icon} />)}
                </span>
              ))}
            </p>
            {view.foot && (
              <div className="wthr__facts" style={{ fontSize: view.foot.size }} data-testid="weather-facts">
                {view.foot.list.map(({ key, ...fact }) => <Fact key={key} {...fact} />)}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
};

/** Its place while the first weather loads. */
export const WeatherSentenceSkeleton = ({ size }) => (
  <div className={`wthr wthr--${size} animate-pulse`} aria-hidden="true">
    <div style={{ display: "grid", gap: size === "card" ? 12 : 9 }}>
      {(size === "card" ? [44, 82, 58, 70] : [58, 88]).map((width) => (
        <span key={width} className="wthr__bone" style={{ width: `${width}%`, height: size === "card" ? 18 : 15 }} />
      ))}
    </div>
  </div>
);
