import { skyKind } from "../../components/ui/WeatherAtmosphere.jsx";

/**
 * What the weather face says. Every text comes out in sentence case, ready to be
 * set: a no-break space keeps "in" with its city and a number with its unit.
 */

const NBSP = "\u00a0";
const MINUS = "\u2212";

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** "thunderstorm · hail" reads as "Thunderstorm with hail". */
export const conditionText = (description) => capitalize(description.replace(" · ", ` with${NBSP}`));

/** The same text for a place where the long word does not fit. */
export const shortened = (text) => text.replace("Thunderstorm", "Thunder");

export const degrees = (value) => `${String(value).replace("-", MINUS)}°`;

/** The sky now and where. Without a city the felt temperature takes its place. */
export const nowSentence = ({ description, feelsLike }, city) => {
  const condition = conditionText(description);
  if (city) return `${condition} in${NBSP}${city}`;
  return feelsLike == null ? condition : `${condition}, feels${NBSP}like${NBSP}${degrees(feelsLike)}`;
};

/** The next change in the sky, or null while there is none to announce. */
export const nextSentence = (forecast, code) => {
  if (!forecast) return null;
  const { type, hours, description } = forecast;
  if (type === "persist") {
    const same = skyKind(forecast.code) === skyKind(code);
    return same ? null : `${conditionText(description)} soon`;
  }
  const change = type === "clearing" ? "Clearing up" : conditionText(description);
  return `${change} in${NBSP}${hours}${NBSP}${hours === 1 ? "hour" : "hours"}`;
};

/** Quips are written in lower case. On the card they are sentences, with real apostrophes. */
export const quipSentence = (quip) => (quip || "")
  .replaceAll("'", "\u2019")
  .replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase())
  .replace(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day/g, capitalize);
