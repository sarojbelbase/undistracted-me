# Solid, Retro, unread mail and a better agenda

**Goal:** widget styles that carry their own colors (Solid, Retro), a weather
sentence over the moving sky, bare profile icons, unread mail and an agenda that
uses what Google Calendar tells us.

**Spec:** Saroj's request of 2026-12-24, summed up per task below.

## Rules for every task

- AGENTS.md holds. Above all: no em dashes, no Oxford commas, `--w-*` tokens,
  `netFetch` for the internet, `StepDialog`, copy in the copy maps, tokens and
  personal data only in `chrome.storage.local`, no new dependencies.
- Settings copy is short, plain and human. Say only what is needed.
- Default widget sizes look as before unless the task says otherwise.
- Every state works with the keyboard, in light and dark, and with reduced motion.
- Text contrast is at least 4.5 to 1, icons and edges that carry meaning 3 to 1.
- Tests come with the change (`tests/unit/**`, Vitest). Run only the files you touch.

## Decisions

| Question | Decision |
|---|---|
| Names | Style `solid` is "Solid", style `retro` is "Retro". `comic` becomes `retro`, `canvasBg.type 'theme'` becomes `cardStyle 'solid'` + `palette` |
| Who decides the colors | Paper and Glass: the accent and the background, as before. Solid: its palette, for the page, cards, Focus Mode and notes. Retro: its 12 colors |
| Settings | One row "Widget style" with an icon each. Under it "Colors" for Solid, "Highlight" for Retro. Accent and Background step aside where the style decides |
| Per widget color | Retro only: automatic per widget type, or picked in the widget's own menu |
| Mail | Opt-in per profile. Only the number of unread mails is read, from `users.labels.get`. The scope is asked for when it is turned on, never at sign-in |
| Lotus | The first profile is called Personal. A stored "Lotus" nobody renamed follows |

## Tasks

1. **Styles foundation** (`app/theme/look.js`, store v6, `themeInit`, palettes, settings, icons, search). Reads any older stored settings and answers with the new shape, in one place.
2. **Retro everywhere** (`app/theme/retro.js`, `styles/_retro.scss`): canvas, Focus Mode, notes, dialogs, popup. Flat fills, no shadows, no outlines, black or white ink by contrast.
3. **Weather sentence**: one flowing sentence in one size over the 3D sky, bright facts, quiet filler words. In Solid and Retro the sky is a relief of the card's own color.
4. **Paper**: the switch dot goes all the way, pen lines are 1 px thicker.
5. **Profiles**: icon without a tile, in the profile's accent. Google's account picture is one of the icons.
6. **Agenda**: the expanded view of Upcoming events, grouped by day, with place, call, people and your answer.
7. **Unread mail**: core, worker, setting, then the places: the profile island, the switcher, Settings, the toolbar popup, Focus Mode and the command palette.
8. **Docs, landing, changelog, privacy**.
9. **Checks**: unit, Playwright, both builds, pictures in light and dark.

## What bites

- Another device or an old backup still says `comic` or `theme`: it has to arrive as the new shape, in every reader.
- A browser that is not updated yet syncs with one that is: neither may lose its look.
- A parked profile has a Google sign-in that ended: no count, no error on the page in use.
- The user unticks the mail permission on Google's page: say so, stay off.
- An event without a guest list, with 200 guests, over several days, or declined.
