/**
 * The merge rules. Pure: no storage, no network, no clock of its own.
 *
 * What syncs is a flat map of small pieces ("registers"): one setting, one
 * task, one note, one breakpoint of the layout.
 *
 *   path -> [stamp, value]          a piece that exists
 *   path -> [stamp]                 a piece that was removed
 *   path -> [stamp, value, seen]    a note, which also knows the edits it builds on
 *                                   (value is null once removed)
 *
 * Two devices may merge in any order, any number of times, and end up with the
 * same thing. The newest stamp wins, except for notes: two texts written without
 * knowing of each other are both kept.
 */
import { sameValue } from '../utilities/mirrorStorage';

export { sameValue };

/** Removed pieces are remembered this long, so an old device cannot bring them back. */
export const KEEP_REMOVED_MS = 365 * 24 * 60 * 60 * 1000;

const NOTE = 'n/';
export const ORDER = '~';

// ─── Stamps ───────────────────────────────────────────────────────────────────

/** Sorts by time, then counter, then device: `0lq3v2x9k-0001-<device>`. */
export const makeStamp = (ms, count, device) =>
  `${Math.max(0, Math.floor(ms)).toString(36).padStart(9, '0')}-${count.toString(36).padStart(4, '0')}-${device}`;

export const stampTime = (stamp) => parseInt(stamp.slice(0, 9), 36) || 0;
const stampCount = (stamp) => parseInt(stamp.slice(10, 14), 36) || 0;

/** Older than any real edit: for what a device had before it first synced. */
export const oldest = (device, ms = 0) => makeStamp(ms, 0, device);

/**
 * Makes stamps for one round of edits. A stamp is always newer than the one it
 * replaces, even when this computer's clock is behind.
 */
export function stamper(nowMs, device) {
  let count = 0;
  return (after) => {
    count += 1;
    if (after && stampTime(after) >= nowMs) {
      return makeStamp(stampTime(after), stampCount(after) + 1, device);
    }
    return makeStamp(nowMs, count, device);
  };
}

// ─── One register ─────────────────────────────────────────────────────────────

export const isRemoved = (reg) => reg.length < 2;
export const isNotePath = (path) => path.startsWith(NOTE) && !path.endsWith(`/${ORDER}`);

const textOf = (reg) => (isRemoved(reg) ? '' : (reg[1]?.text ?? ''));

/** Same stamp, different value: only a restored or copied device does that. */
const tieBreak = (a, b) => (JSON.stringify(a) >= JSON.stringify(b) ? a : b);
const newest = (a, b) => (a[0] === b[0] ? tieBreak(a, b) : a[0] > b[0] ? a : b);

const joinSeen = (a, b) => {
  const out = { ...a };
  for (const [device, n] of Object.entries(b)) out[device] = Math.max(out[device] ?? 0, n);
  return Object.fromEntries(Object.entries(out).sort(([x], [y]) => (x < y ? -1 : 1)));
};
/** Does the edit that has `a` build on everything in `b`? */
const covers = (a, b) => Object.entries(b).every(([device, n]) => (a[device] ?? 0) >= n);

/** A removed note keeps what it had seen too: `[stamp, null, seen]`. */
const noteGone = (reg) => reg[1] == null;
const noteSeen = (reg) => reg[2] ?? {};

function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * Merge two versions of a note.
 * @returns {{ reg: Array, copy: Array | null }} `copy` is `[path, register]` for
 *   a text that lost and must not disappear
 */
function mergeNote(path, a, b) {
  const seenA = noteSeen(a);
  const seenB = noteSeen(b);
  const aKnowsB = covers(seenA, seenB);
  const bKnowsA = covers(seenB, seenA);
  if (aKnowsB && !bKnowsA) return { reg: a, copy: null };
  if (bKnowsA && !aKnowsB) return { reg: b, copy: null };
  if (aKnowsB) return { reg: newest(a, b), copy: null }; // the same edit

  // Neither knew of the other. An edit beats a removal, then the newest wins.
  const winner = noteGone(a) !== noteGone(b) ? (noteGone(a) ? b : a) : newest(a, b);
  const loser = winner === a ? b : a;
  const reg = [winner[0], winner[1], joinSeen(seenA, seenB)];
  const lost = noteGone(loser) ? '' : textOf(loser).trim();
  if (!lost || textOf(winner).includes(lost)) return { reg, copy: null };
  const id = `${loser[1].id}-c${hash(loser[0])}`;
  const copyPath = `${path.slice(0, path.lastIndexOf('/'))}/${encodeURIComponent(id)}`;
  return { reg, copy: [copyPath, [loser[0], { ...loser[1], id }, {}]] };
}

// ─── The whole map ────────────────────────────────────────────────────────────

/** Is the piece at this path there? */
export const isLive = (path, reg) => !!reg && (isNotePath(path) ? !noteGone(reg) : !isRemoved(reg));

/** Merge `from` into `regs`. Neither is changed. */
export function join(regs, from) {
  const out = { ...regs };
  const queue = Object.entries(from);
  while (queue.length) {
    const [path, theirs] = queue.shift();
    const ours = out[path];
    if (!ours) out[path] = theirs;
    else if (isNotePath(path)) {
      const { reg, copy } = mergeNote(path, ours, theirs);
      out[path] = reg;
      if (copy) queue.push(copy);
    } else out[path] = newest(ours, theirs);
  }
  return out;
}

/** Ids in a list, in order: as last arranged, then anything it did not know of. */
export function orderedIds(regs, at, { newestFirst = false } = {}) {
  const prefix = `${at}/`;
  const live = new Map();
  for (const [path, reg] of Object.entries(regs)) {
    if (!path.startsWith(prefix) || path === `${prefix}${ORDER}` || !isLive(path, reg)) continue;
    const id = path.slice(prefix.length);
    if (!id.includes('/')) live.set(id, reg[0]);
  }
  const known = (regs[`${prefix}${ORDER}`]?.[1] ?? []).filter((id) => live.has(id));
  const listed = new Set(known);
  const rest = [...live].filter(([id]) => !listed.has(id));
  rest.sort(([idA, a], [idB, b]) => (a === b ? (idA < idB ? -1 : 1) : a < b ? -1 : 1));
  const extra = rest.map(([id]) => id);
  return newestFirst ? [...extra.reverse(), ...known] : [...known, ...extra];
}

/**
 * Record what changed on this device since the last time.
 *
 * @param {Object} regs what this device last knew
 * @param {{ values: Object, covered: string[], lists: Object[], isDefault: Function }} local
 *   what is stored now (see map.js). Only a path under `covered` can be found missing.
 * @param {{ device: string, now: number }} options
 * @returns {{ regs: Object, changed: string[] }} `changed` holds the touched paths
 */
export function recordEdits(regs, local, { device, now }) {
  const next = { ...regs };
  const changed = [];
  const stamp = stamper(now, device);

  const put = (path, value) => {
    const before = next[path];
    const at = stamp(before?.[0]);
    if (isNotePath(path)) {
      const seen = before ? noteSeen(before) : {};
      next[path] = [at, value ?? null, joinSeen(seen, { [device]: (seen[device] ?? 0) + 1 })];
    } else next[path] = value === undefined ? [at] : [at, value];
    changed.push(path);
  };

  const sameAsKnown = (path, reg, value) =>
    isLive(path, reg) &&
    (isNotePath(path) ? textOf(reg) === (value?.text ?? '') : sameValue(reg[1], value));

  for (const [path, value] of Object.entries(local.values)) {
    const reg = next[path];
    if (sameAsKnown(path, reg, value)) continue;
    // A default nobody chose is not an edit: it must not beat a real choice.
    if (!reg && local.isDefault(path, value)) continue;
    put(path, value);
  }

  for (const [path, reg] of Object.entries(regs)) {
    if (path in local.values || path.endsWith(`/${ORDER}`) || !isLive(path, reg)) continue;
    if (local.covered.some((prefix) => path.startsWith(prefix))) put(path);
  }

  for (const list of local.lists) {
    const now_ = orderedIds(next, list.at, list);
    const shown = list.ids.filter((id) => now_.includes(id));
    if (!sameValue(now_, shown)) put(`${list.at}/${ORDER}`, shown);
  }
  return { regs: next, changed };
}

/** Forget removals old enough that no device can still disagree. */
export function forgetOld(regs, now) {
  const limit = now - KEEP_REMOVED_MS;
  const kept = Object.entries(regs).filter(
    ([path, reg]) => isLive(path, reg) || path.endsWith(`/${ORDER}`) || stampTime(reg[0]) > limit,
  );
  return kept.length === Object.keys(regs).length ? regs : Object.fromEntries(kept);
}
