# Sync

Your setup is the same on every device, through the private app data folder of
your own Google Drive. There is no button, no push or pull and no conflict dialog.
Each profile syncs with its own account and never with another.

## The idea

**No two devices write the same file.** Drive has no locks and no conditional
writes, so any design where devices share a file can lose an edit. Here each
device writes only `um5.<device>.<shard>.json` and reads everyone else's. Every
file holds the whole merged state of its shard, so one of them is enough to start
from.

The setup is a flat map of small pieces: one setting, one task, one note. Each has
a stamp that always grows, even when a clock is behind. Merging the same files in
any order gives the same result everywhere.

- The newest stamp wins.
- **Notes are different.** Two texts written without knowing of each other are both
  kept: the second becomes a copy.
- A removed piece leaves a marker for months, so an old device can not bring it back.
- The first sync joins what is here with what is in Drive. Nothing is replaced whole.

## One round (`app/sync/cycle.js`)

List the files, read those that changed, take what is stored now, note what
changed here since the last round, merge, show it, write our own files if they
differ. The part between reading storage and writing it does not wait, so an edit
can not slip in between.

| File in `app/sync/` | What it does |
|---|---|
| `merge.js` | The merge rules. Pure |
| `map.js` | What syncs, and where it is stored. **Add new things here** |
| `cycle.js` | One round. Storage and Drive come in as ports |
| `drive.js` | Calls to Drive, and what its errors mean |
| `live.js` | Reads and writes live storage, keeps earlier versions |
| `engine.js` | When a round runs |
| `bridge.js` | Tells the open page what sync or another tab changed |
| `legacy.js` | Reads the files of the sync before 5.4 |
| `useSyncLine.js`, `tellProblems.js` | What the user is told |

## When

2.5 s after an edit (10 s at most), when a tab opens or comes back, on going
online, when a tab is hidden, and every 30 s while you look (5 min when idle).
One tab at a time (`navigator.locks`). Failures back off up to 15 min.

## What stays on the device

Blocked sites, watched pages, flows, tokens, caches, timers, which note is open.

## When something is wrong

| State | What happens |
|---|---|
| `offline` | Edits wait here and sync later |
| `signed_out`, `no_access` | Says so once, with a way to sign in. The setup stays |
| `full` | Drive has no space. Tries again by itself |
| `newer` | Another device wrote a format this version can not read. Its files are left alone |

**Earlier versions** (Settings, Accounts & data): up to 5, one before the first
sync, one a day, one before a restore. A restore is an edit like any other, so the
other devices follow.

**Reset** stops sync and signs out before it deletes, so an empty page is never
taken for a wish to delete everything in Drive.

## From the sync before

The old files (`v4`) are read once and never changed or deleted. A device that
still runs the old version keeps using them, but the two no longer see each
other's edits: update every device.

## Tests

`tests/unit/sync` runs many devices in memory with a fake Drive, random edits,
failures and wrong clocks. `profiles-extension.spec.js` does it in real browsers.
