# Profiles

A profile is one Google account and the whole new tab that goes with it. Sign in
with a work and a personal account and each has its own widgets, layout, notes,
tasks, settings and sync. It replaces the profiles of 4.9 to 5.3, which were sets
of overrides on one shared setup.

## Rules

- There is always one profile, **Personal** (`home`). It works signed out and can not
  be removed. A stored name of Lotus that nobody changed follows to Personal
  (`registry.js`).
- Every other profile is made by signing in. Its id is a hash of the address, so
  it is the same on every device and does not show the address.
- One account, one profile. A second sign-in with the same account offers the
  profile that is there. Signing in to a profile with another account asks first.
- Name, colour and icon travel with the account. A profile added on a second
  device already has its name. The icon can be the picture of the Google account.
- At most 8 profiles, names up to 24 characters.
- Removing a profile clears it from this browser. Its files stay in Google Drive.

## Storage: live and parked

The live keys in localStorage and `chrome.storage.local` always belong to the
profile in use, so no widget or store knows about profiles. The others are parked
whole in `um_ws:<id>`.

| File in `app/profiles/` | What it does |
|---|---|
| `keys.js` | Which keys belong to the browser and stay put. Everything else is parked |
| `registry.js` | The list of profiles (`um_profiles`), and a copy without addresses for the first paint |
| `workspace.js` | The switch, with a journal so a crash half way is finished on the next start |
| `fence.js` | Stops a page of the old profile from writing after a switch |
| `boot.js` | First import of every page: installs the fence, finishes a cut-off switch |
| `useProfilesStore.js` | Add, edit, remove and switch for the UI |
| `requests.js` | Switches asked for by the service worker (a routine or the AI tool) |
| `fromV5.js` | Coming from the earlier profiles: keeps the setup and the routines |

**A new storage key** goes with its profile by itself. Add it to `keys.js` only
when it is about the browser. Blocked sites, flows, location and Look Away are:
a switch must not lift a block.

Parked copies are why the manifest asks for `unlimitedStorage`.

## Screens

- Settings, Profiles (`settings/Profiles.jsx`): a card for each profile with a small
  picture of its new tab (`components/profiles/MiniTab.jsx`), how much is in it and
  when it last synced. `components/profiles/inside.js` reads that: live storage for
  the profile in use, the parked copy for the others. With one profile the tab shows
  an example of two instead. The dialogs are in `components/profiles/ProfileDialogs.jsx`.
- The profile's own island in the top right corner (`ModeDock/ModeDock.jsx`), also in
  Focus Mode, and the toolbar popup: the switcher (`ProfileSwitcher/ProfileSwitcher.jsx`).
  It shows from the second profile on.
- The profile is drawn by `components/ui/ProfileMark.jsx`: its icon in its color with
  nothing around it, the same everywhere. The name always sits beside it as text.
- Unread mail (`app/mail/`, `components/ui/UnreadMail.jsx`): off for each profile until
  it is turned on in Settings, Profiles. Then the count of unread conversations shows
  next to the profile name, in the corner, Focus Mode, the switcher, the cards in
  Settings, the toolbar popup and the search ("Open Gmail"). Only then is the
  `gmail.labels` permission asked for. Only the number is read and stored, never a mail,
  a sender or a subject. Turning it off, signing out or removing the profile deletes
  its count.
- Command palette: "Switch to ...".
- `ProfileNote.jsx` is a small line at the top during a switch and the first sync of an account. The page is never covered.

Words are in `settings/copy/profiles.js`, styles in `_v5-polish.scss` (`.um-dock*`,
`.um-switch*`) and `_settings.scss`.

## Tests

`tests/unit/profiles`, `tests/unit/workspace`, and the built extension on two
devices with a fake Google:

```bash
VITE_GOOGLE_CLIENT_ID=test VITE_POSTHOG_KEY= bun run build
bunx playwright test -c tests/playwright/extension.config.js
```
