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

/**
 * The small Minimal cards: the sky now and where. Without a city the felt
 * temperature takes its place, and what is not known is left out.
 */
export const nowSentence = ({ description, feelsLike }, city) => {
  const condition = conditionText(description);
  if (city) return `${condition || "Now"} in${NBSP}${city}`;
  if (feelsLike == null) return condition || "Right now";
  return `${condition ? `${condition}, feels` : "Feels"}${NBSP}like${NBSP}${degrees(feelsLike)}`;
};

// ── Expressive: the whole weather as one sentence ────────────────────────────

const POSSIBLE = " possible";
/** The few words a sky needs in large type. */
const short = (description) => shortened(description.split(" · ")[0]).replace("clear sky", "clear").replace("clearing up", "clearing").replace("light ", "");

/**
 * What the sky does next: `code` for its icon, `words` for the weather and `rest`
 * for when. While nothing changes it says how long it stays. null if nobody knows.
 */
const nextSky = (forecast, { code, description }) => {
  if (forecast?.code == null) return code == null ? null : { code, words: description, rest: "" };
  const { type, hours } = forecast;
  const span = `${hours}${NBSP}${hours === 1 ? "hr" : "hrs"}`;
  if (type === "persist") {
    if (code == null) return { code: forecast.code, words: forecast.description, rest: `next ${span}` };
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
 *
 * What is not known is left out, and the rest still reads as a sentence:
 *   no city       24° now feels 18° (icon) rain next 2 hrs
 *   no degrees    (icon) cloudy in New York (icon) rain in 2 hrs
 *   no sky        24° now in New York feels 18°
 */
export const sentence = ({ weather, forecast, city }, size) => {
  const { temperature, feelsLike, code, description } = weather;
  const next = nextSky(forecast, weather);
  const sky = (at) => [{ code: at.code, glue: true }, { text: short(at.words), fact: true }];
  const warm = temperature != null;
  // Without degrees the sky opens the sentence and is not said a second time.
  const now = warm || code == null ? [] : sky({ code, words: description });
  const said = now.length > 0 && short(next.words) === short(description);
  const place = city && size !== "tile";
  const feels = feelsLike != null && feelsLike !== temperature && (size === "card" || !warm);
  return [
    ...(warm ? [{ text: degrees(temperature), fact: true }] : now),
    ...(warm || !place ? [{ text: "now" }] : []),
    ...(place ? [{ text: "in", glue: true }, { text: city, fact: true }] : []),
    ...(feels ? [{ text: "feels", glue: true }, { text: degrees(feelsLike), fact: true }] : []),
    ...(next && !said ? [...sky(next), ...(next.rest ? [{ text: next.rest }] : [])] : []),
  ];
};

/** The same for a screen reader, in full words. */
export const spoken = ({ weather, forecast, city }, unitLabel) => {
  const { temperature, feelsLike, description } = weather;
  const next = nextSky(forecast, weather);
  const when = next?.rest.replace(/hrs?$/, (unit) => (unit === "hr" ? "hour" : "hours"));
  const warm = temperature == null ? "" : `${temperature} degrees ${unitLabel === "C" ? "Celsius" : "Fahrenheit"}`;
  const now = [warm, warm ? plain(description) : conditionText(description)].filter(Boolean).join(" and ");
  return [
    now && `${now} now${city ? ` in ${city}` : ""}.`,
    feelsLike == null ? "" : `Feels like ${feelsLike} degrees.`,
    when && `${conditionText(next.words)} ${when}.`,
  ].filter(Boolean).join(" ").replaceAll(NBSP, " ");
};

// ── Expressive without weather: the same sentence, and what to do about it ───

/** No place to show the weather of. `mark` is an icon that Sentence.jsx knows. */
export const noPlace = (size) => [
  { text: "no", glue: true },
  { text: "place", fact: true },
  ...(size === "tile" ? [] : [{ text: "yet" }]),
  { mark: "place", glue: true },
  { text: size === "tile" ? "pick one" : "pick a city", fact: true },
  ...(size === "card" ? [{ text: "to see the sky" }] : []),
];

/** The place is known, its weather did not come. */
export const noWeather = (city, size) => [
  { text: "no", glue: true },
  { text: "weather", fact: true },
  ...(city && size === "card" ? [{ text: "in", glue: true }, { text: city, fact: true }] : []),
  ...(size === "tile" ? [] : [{ text: size === "strip" ? "now" : "right now" }]),
  { mark: "again", glue: true },
  { text: "try again", fact: true },
];
