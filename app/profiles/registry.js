/**
 * The list of profiles on this browser.
 *
 * A profile is one Google account and the setup that goes with it. The first
 * one is there from the start and works signed out. Every other one is made by
 * signing in, and its name, colour and icon travel with that account.
 *
 * `{ v: 1, activeId, items: [{ id, name, color, icon, home, createdAt, account }] }`
 * `account` is `{ email, name, picture }`, or null when no account was ever used.
 * It stays after signing out, so the same account can be asked for again.
 */
import { ACCENT_COLORS } from '../constants/accents';
import { REGISTRY_KEY, VIEW_KEY } from './keys';
import { kvGet, kvSet } from './kv';
import { rawChrome, rawLocal } from './fence';

export const HOME_ID = 'home';
export const HOME_NAME = 'Personal';
/** What the first profile was called before. A stored one that still is follows. */
const OLD_HOME_NAME = 'Lotus';
export const MAX_NAME = 24;
export const MAX_PROFILES = 8;

export const PROFILE_COLORS = ACCENT_COLORS.map((c) => c.name).filter((name) => name !== 'Default');
export const PROFILE_ICONS = Object.freeze([
  'lotus', 'briefcase', 'person', 'book', 'home', 'heart', 'star', 'moon', 'music', 'gamepad', 'search',
  'picture', // the picture of the profile's Google account
]);

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

function cleanAccount(raw) {
  const email = text(raw?.email, 254);
  if (!email) return null;
  return { email, name: text(raw.name, 120) || null, picture: text(raw.picture, 2048) || null };
}

export function cleanProfile(raw, index = 0) {
  const id = text(raw?.id, 64);
  if (!id) return null;
  return {
    id,
    name: text(raw.name, MAX_NAME) || (id === HOME_ID ? HOME_NAME : 'Profile'),
    color: PROFILE_COLORS.includes(raw.color) ? raw.color : PROFILE_COLORS[index % PROFILE_COLORS.length],
    icon: PROFILE_ICONS.includes(raw.icon) ? raw.icon : 'person',
    home: id === HOME_ID,
    guessed: raw.guessed === true, // the look is our suggestion, nobody chose it
    createdAt: Number(raw.createdAt) || 0,
    account: cleanAccount(raw.account),
  };
}

export const homeProfile = () =>
  cleanProfile({ id: HOME_ID, name: HOME_NAME, color: 'Rose', icon: 'lotus', createdAt: 0 });

/** Any stored value in, a usable registry out: the home profile always exists. */
export function cleanRegistry(raw) {
  const items = [];
  for (const entry of Array.isArray(raw?.items) ? raw.items : []) {
    const profile = cleanProfile(entry, items.length);
    if (profile && !items.some((p) => p.id === profile.id)) items.push(profile);
  }
  if (!items.some((p) => p.home)) items.unshift(homeProfile());
  const home = items.find((p) => p.home);
  if (home.name === OLD_HOME_NAME) {
    const taken = items.some((p) => p !== home && p.name.toLowerCase() === HOME_NAME.toLowerCase());
    home.name = taken ? 'Home' : HOME_NAME;
  }
  const activeId = items.some((p) => p.id === raw?.activeId) ? raw.activeId : HOME_ID;
  return { v: 1, activeId, items };
}

export async function readRegistry() {
  return cleanRegistry((await kvGet(REGISTRY_KEY))[REGISTRY_KEY] ?? readView());
}

/** What the first paint shows, read without waiting. Holds no account. */
export function readView() {
  try {
    return cleanRegistry(JSON.parse(rawLocal.get(VIEW_KEY)));
  } catch {
    return cleanRegistry(null);
  }
}

export function writeView(registry) {
  const items = registry.items.map(({ account: _account, ...rest }) => rest);
  try {
    rawLocal.set(VIEW_KEY, JSON.stringify({ ...registry, items }));
  } catch {
    /* full: the list is read from extension storage a moment later */
  }
}

export async function writeRegistry(registry) {
  const next = cleanRegistry(registry);
  // The web page has only localStorage, where an address must not be. It finds
  // the account again through its sign-in.
  const stored = rawChrome() ? next : { ...next, items: next.items.map((p) => ({ ...p, account: null })) };
  await kvSet({ [REGISTRY_KEY]: stored });
  writeView(next);
  return next;
}

export const activeOf = (registry) =>
  registry.items.find((p) => p.id === registry.activeId) ?? registry.items[0];

/** Google addresses are the same whatever their case. */
export const sameAccount = (a, b) =>
  !!a?.email && !!b?.email && a.email.toLowerCase() === b.email.toLowerCase();
