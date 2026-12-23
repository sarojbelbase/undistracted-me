/**
 * One round of sync: get what is new, merge it, show it, send what changed here.
 *
 * Each device writes only its own files (`um5.<device>.<shard>.json`) and reads
 * everyone else's. No two devices ever write the same file, so no write can be
 * lost, and nothing has to be locked or asked. Every file holds the whole merged
 * state of its shard, so any single one of them is enough to start from.
 *
 * Storage and Drive come in as `ports`, so tests can run many devices in memory.
 */
import { LEGACY_META_KEY, legacyNote, legacyToRegs, readLegacyFiles } from './legacy';
import { SHARDS, hasChanges, isContent, joinAccount, readLocal, shardOf, toStorage } from './map';
import { forgetOld, join, oldest, recordEdits } from './merge';

const FORMAT = 1;
const FILE = /^um5\.([a-z0-9]+)\.([a-z]+)\.json$/;
const fileName = (device, shard) => `um5.${device}.${shard}.json`;

/** Past this many files, old devices are folded into this one's files. */
const MANY_FILES = 40;
const LONG_UNUSED_MS = 90 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const emptyRecord = (device) => ({
  v: FORMAT,
  device,
  joined: false, // has this profile ever synced?
  regs: {},
  files: {}, // file id -> checksum already merged
  mine: {}, // shard -> { id, nonce }
  dirty: [], // shards with edits not sent yet
  pointAt: 0,
});

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** Read every file that changed since the last round. */
async function readNews(files, record, drive) {
  const news = { regs: {}, files: {}, mine: { ...record.mine }, extra: [], cloned: false, newer: false };
  const ours = files.map((file) => ({ file, match: FILE.exec(file.name) })).filter(({ match }) => match);

  await Promise.all(ours.map(async ({ file, match: [, device, shard] }) => {
    const known = record.files[file.id];
    const own = device === record.device;
    if (known && known === file.md5) {
      news.files[file.id] = known;
      return;
    }
    const text = await drive.read(file.id);
    if (text == null) return; // removed in between
    const data = parse(text);
    if (!data?.regs) return; // broken: tried again next time
    if (data.v > FORMAT) {
      news.newer = true;
      return;
    }
    news.files[file.id] = file.md5;
    news.regs = join(news.regs, data.regs);
    if (!own) return;
    const mine = record.mine[shard];
    // A file in our name that we did not write: this browser was copied.
    if (mine?.id === file.id && mine.nonce !== data.nonce) news.cloned = true;
    // Created, but the answer never arrived.
    else if (!mine?.id && news.mine[shard]?.id == null) news.mine[shard] = { id: file.id, nonce: data.nonce };
    else if ((mine ?? news.mine[shard]).id !== file.id) news.extra.push(file.id);
  }));
  return news;
}

/** The setup of a device that used the previous sync, as last agreed on. */
function legacyBase(snapshot) {
  const meta = parse(snapshot.ls[LEGACY_META_KEY]);
  if (!meta) return null;
  const regs = legacyToRegs(meta);
  // Whatever it kept no record of counts as old, so the shared copy wins.
  for (const [path, value] of Object.entries(readLocal(snapshot).values)) {
    if (regs[path] || path.startsWith('p/')) continue;
    if (path.startsWith('n/notes/')) regs[path] = legacyNote(value)[1];
    else if (path.startsWith('n/')) regs[path] = [oldest('v4', value.updatedAt), value, {}];
    else regs[path] = [oldest('v4', value?.updatedAt), value];
  }
  return regs;
}

/** Merge what came in with what is stored now. No waiting in here. */
function mergeRound(record, snapshot, incoming, now) {
  const edits = (regs, from) => recordEdits(regs, readLocal(from), { device: record.device, now });

  if (!record.joined && Object.keys(incoming).length) {
    const base = legacyBase(snapshot);
    if (!base) {
      const { keep, snapshot: cleared } = joinAccount(snapshot, (value, path) =>
        // Content counts as old, a widget that holds some goes after the others.
        oldest(record.device, path.startsWith('w/') ? now : value?.updatedAt));
      const joined = join(incoming, keep);
      // A name the user gave this profile is an edit like any other, our guess is not.
      const own = readLocal(snapshot);
      const look = Object.fromEntries(Object.entries(own.values).filter(([path, value]) => !snapshot.guessed && path.startsWith('p/') && !own.isDefault(path, value)));
      const { regs, changed } = recordEdits(joined, { ...own, values: look, covered: [], lists: [] }, { device: record.device, now });
      const changes = toStorage(regs, cleared, now);
      // Keys that were cleared and have nothing to replace them.
      for (const [key, value] of Object.entries(cleared.ls)) {
        if (value !== snapshot.ls[key] && !(key in changes.ls)) changes.ls[key] = value;
      }
      return { regs, changed: [...Object.keys(keep), ...changed], changes };
    }
    const mine = edits(base, snapshot);
    const regs = join(mine.regs, incoming);
    return { regs, changed: Object.keys(base).filter(isContent).concat(mine.changed), changes: toStorage(regs, snapshot, now) };
  }

  const mine = edits(record.joined ? record.regs : (legacyBase(snapshot) ?? {}), snapshot);
  const regs = join(mine.regs, incoming);
  return {
    regs,
    changed: record.joined ? mine.changed : Object.keys(mine.regs),
    changes: toStorage(regs, snapshot, now),
  };
}

const shardRegs = (regs, shard) =>
  Object.fromEntries(Object.entries(regs).filter(([path]) => shardOf(path) === shard));

/** Write one of this device's own files. */
async function send(record, shard, ports) {
  const nonce = ports.newId();
  const text = JSON.stringify({ v: FORMAT, device: record.device, nonce, at: ports.now(), regs: shardRegs(record.regs, shard) });
  const { id } = record.mine[shard] ?? {};
  // Saved first: if the answer gets lost, the file is still known to be ours.
  record.mine[shard] = { id, nonce };
  await ports.save(record);
  const saved = (id && (await ports.drive.update(id, text))) || (await ports.drive.create(fileName(record.device, shard), text));
  record.mine[shard] = { id: saved.id, nonce };
  record.files[saved.id] = saved.md5;
  record.dirty = record.dirty.filter((name) => name !== shard);
  await ports.save(record);
}

/**
 * @param {Object} ports
 *   `load()`, `save(record)`: this profile's sync record
 *   `read()`: a snapshot of live storage, `write(changes)`: change it
 *   `flush()`: have open editors save what is being typed
 *   `drive`: `list`, `read`, `create`, `update`, `remove`
 *   `keepPoint(snapshot, reason)`: put a restore point aside
 *   `now()`, `newId()`
 * @returns {Promise<{ received: boolean, sent: boolean, newer: boolean, first: boolean }>}
 */
export async function runCycle(ports) {
  const record = (await ports.load()) ?? emptyRecord(ports.newId());
  const files = await ports.drive.list();
  const news = await readNews(files, record, ports.drive);
  if (news.newer) return { received: false, sent: false, newer: true, first: false };

  const first = !record.joined;
  let incoming = news.regs;
  if (first) incoming = join(await readLegacyFiles(files, ports.drive), incoming);

  // Someone else's news may touch what is open: save the typing first, then read.
  await ports.flush(Object.keys(incoming).length > 0);
  const snapshot = await ports.read();
  const now = ports.now();
  const { regs, changed, changes } = mergeRound(record, snapshot, incoming, now);

  const received = hasChanges(changes);
  if (received) {
    if (first || now - record.pointAt > DAY_MS) {
      await ports.keepPoint(snapshot, first ? 'join' : 'daily');
      record.pointAt = now;
      // Storage was free to change while that was written.
      return finish(record, news, ports, { first, again: true, incoming, files });
    }
    // Storage first, record second: cut short in between, the next round finds
    // the new values already stored and nothing is undone.
    await ports.write(changes);
  }
  return finish(record, news, ports, { first, regs, changed, received, files });
}

async function finish(record, news, ports, round) {
  let { regs, changed, received } = round;
  if (round.again) {
    const merged = mergeRound(record, await ports.read(), round.incoming, ports.now());
    await ports.write(merged.changes);
    ({ regs, changed } = merged);
    received = true;
  }

  record.regs = forgetOld(regs, ports.now());
  record.files = news.files;
  record.mine = news.mine;
  record.joined = true;
  const dirty = new Set([...record.dirty, ...changed.map(shardOf)]);
  if (news.cloned) {
    record.device = ports.newId();
    record.mine = {};
    SHARDS.forEach((shard) => dirty.add(shard));
  }
  for (const [shard, mine] of Object.entries(record.mine)) {
    // Gone from Drive: put it back.
    if (mine.id && !round.files.some((file) => file.id === mine.id)) {
      delete record.mine[shard];
      dirty.add(shard);
    }
  }
  const fold = round.files.length > MANY_FILES
    ? round.files.filter((file) => {
        const device = FILE.exec(file.name)?.[1];
        return device && device !== record.device && news.files[file.id] && ports.now() - file.at > LONG_UNUSED_MS;
      })
    : [];
  // Everything in them is in ours by now. It has to be sent before they go.
  fold.forEach((file) => dirty.add(FILE.exec(file.name)[2]));
  if (news.extra.length) SHARDS.forEach((shard) => dirty.add(shard));
  record.dirty = SHARDS.filter((shard) => dirty.has(shard) && Object.keys(shardRegs(record.regs, shard)).length);
  await ports.save(record);

  const sent = record.dirty.length > 0;
  for (const shard of [...record.dirty]) await send(record, shard, ports);
  for (const id of [...news.extra, ...fold.map((file) => file.id)]) await ports.drive.remove(id);
  return { received, sent, newer: false, first: round.first };
}
