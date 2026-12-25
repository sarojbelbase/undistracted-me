import { skyKind } from "./sky/look.js";

/**
 * What the weather says. A no-break space keeps "in" with its city and a number
 * with its unit.
 */

export const NBSP = "\u00a0";
const MINUS = "\u2212";

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
/** "thunderstorm · hail" reads as "thunderstorm with hail". */
const plain = (description) => description.replace(" · ", ` with${NBSP}`);

export const conditionText = (description) => capitalize(plain(description));

/** The same text for a place where the long word does not fit. */
export const shortened = (text) => text.replace(/thunderstorm/i, (word) => word.slice(0, 7));

export const degrees = (value) => `${String(value).replace("-", MINUS)}°`;

/** The small Minimal cards: the sky now and where. Without a city the felt temperature takes its place. */
export const nowSentence = ({ description, feelsLike }, city) => {
  const condition = conditionText(description);
  if (city) return `${condition} in${NBSP}${city}`;
  return feelsLike == null ? condition : `${condition}, feels${NBSP}like${NBSP}${degrees(feelsLike)}`;
};

// ── Expressive: the whole weather as one sentence ────────────────────────────

const POSSIBLE = " possible";
/** The few words a sky needs in large type. */
const short = (description) => shortened(description.split(" · ")[0]).replace("clear sky", "clear").replace("clearing up", "clearing").replace("light ", "");

/**
 * What the sky does next: `code` for its icon, `words` for the weather and `rest`
 * for when. While nothing changes it says how long it stays.
 */
const nextSky = (forecast, { code, description }) => {
  if (!forecast) return { code, words: description, rest: "" };
  const { type, hours } = forecast;
  const span = `${hours}${NBSP}${hours === 1 ? "hr" : "hrs"}`;
  if (type === "persist") {
    const same = skyKind(forecast.code) === skyKind(code);
    return { code: forecast.code, words: forecast.description, rest: same ? `next ${span}` : "soon" };
  }
  const maybe = forecast.description.endsWith(POSSIBLE);
  return {
    code: forecast.code,
    words: maybe ? forecast.description.slice(0, -POSSIBLE.length) : forecast.description,
    rest: `${maybe ? "maybe " : ""}in${NBSP}${span}`,
  };
};

/**
 * "24° now in New York feels 18° (icon) rain next 2 hrs", in parts:
 *   { text, fact }  a fact is bright, the words between facts are quiet
 *   { code }        the icon of that weather
 * `glue` keeps a part on one line with the start of the next. A strip leaves out
 * how it feels, a tile the city as well.
 */
export const sentence = ({ weather, forecast, city }, size) => {
  const { temperature, feelsLike } = weather;
  const next = nextSky(forecast, weather);
  const feels = size === "card" && feelsLike != null && feelsLike !== temperature;
  return [
    { text: degrees(temperature), fact: true },
    { text: "now" },
    ...(city && size !== "tile" ? [{ text: "in", glue: true }, { text: city, fact: true }] : []),
    ...(feels ? [{ text: "feels", glue: true }, { text: degrees(feelsLike), fact: true }] : []),
    { code: next.code, glue: true },
    { text: short(next.words), fact: true },
    ...(next.rest ? [{ text: next.rest }] : []),
  ];
};

/** The same for a screen reader, in full words. */
export const spoken = ({ weather, forecast, city }, unitLabel) => {
  const { temperature, feelsLike, description } = weather;
  const next = nextSky(forecast, weather);
  const when = next.rest.replace(/hrs?$/, (unit) => (unit === "hr" ? "hour" : "hours"));
  return [
    `${temperature} degrees ${unitLabel === "C" ? "Celsius" : "Fahrenheit"} and ${plain(description)} now${city ? ` in ${city}` : ""}.`,
    feelsLike == null ? "" : `Feels like ${feelsLike} degrees.`,
    when && `${conditionText(next.words)} ${when}.`,
  ].filter(Boolean).join(" ").replaceAll(NBSP, " ");
};
