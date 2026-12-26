/** The words of an event that the agenda shows and searches. */
import { plainText, webUrl } from '../../utilities/calendarEvent';

/** The place without any web address in it: that one is a call or a link. */
export const placeOf = ({ location }) => (location ?? '')
  .replace(/<?https?:\/\/[^\s<>]+>?/g, '')
  .replace(/^[\s,;|]+|[\s,;|:]+$/g, '')
  .trim();

export const callUrl = (event) => webUrl(event.call?.url) || webUrl(event.meetLink);

export const initialsOf = (name) => {
  const words = name.split('@')[0].split(/[\s._-]+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  return words.slice(0, 2).map((word) => [...word.replace(/^[^\p{L}\p{N}]+/u, '')][0]).join('').toUpperCase();
};

export const matches = (event, query) => [
  event.title,
  event.location,
  event.organizer,
  ...(event.people ?? []).map((person) => person.name),
  plainText(event.description),
].some((text) => text?.toLowerCase().includes(query));
