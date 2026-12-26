/**
 * Changelog: the SINGLE SOURCE OF TRUTH for Undistracted Me's release history.
 *
 * Newest first. Every surface that shows release notes reads from here:
 *
 *   • landing/src/data/changelog.js  → /changelogs page + /changelogs.md
 *   • app/constants/whatsNew.js      → the in-app "What's New" note
 *   • scripts/release-notes.mjs      → GitHub release bodies
 *
 * Edit a release (or add a new one) HERE and everything follows. Keep `diff`
 * links pointing at the correct GitHub compare range when you add a version.
 */

export const origin = {
  version: "v1.0.0",
  period: "May 2020 to November 2020",
  title: "The first new tab",
  paragraphs: [
    "Undistracted Me started as a personal itch. Every browser's default new tab was a grid of shortcuts I never asked for, and none of them showed the date I actually lived by: the Nepali Bikram Sambat calendar. So I built a new tab that opened on today's miti, nothing else.",
    "The first version was deliberately tiny: plain HTML, CSS and a little JavaScript, no framework, no build step. A Nepali date at the centre, some offline fonts so it never looked broken without a connection and a couple of easing animations so the load felt considered rather than jarring.",
    "That restraint became the project's north star: every later decision (Vue, then React, then the Vite rewrite) was judged against the same question: does this help someone glance at their new tab and get on with their day or does it pull them in?",
  ],
  milestones: [
    {
      label: "v1.0.0 · May 9, 2020",
      text: "First deployment. A Nepali-date new tab with a bounce-in animation, progressive background loading, offline fonts and the manifest wired up.",
    },
    {
      label: "v1.0.2 · May 10, 2020",
      text: "Font stability pass: offline font availability, a modern-font fallback stack, a 20% performance bump and 30% smaller images.",
    },
    {
      label: "v1.0.3 · May 16, 2020",
      text: "Fixed the miti not rolling over when the day changed, and filled out the README.",
    },
  ],
};

const GH = "https://github.com/sarojbelbase/undistracted-me";

/**
 * Newest release, used by the "What's New" note and the /changelogs hero.
 * Declared on its own so the app bundle (which only reads `latest`) does not
 * carry the whole release history. To add a version: move this object into
 * `releases` right after `latest,` and write the new release here.
 */
export const latest = {
  version: "v5.3.0",
  released: "2026-12-26",
  title: "Profiles, the Notch and new looks",
  kind: "feature",
  blurb:
    "Everything new since 4.5.0. A profile for each Google account, a small bar on web pages, three new widgets, new looks and a faster new tab.",
  summary: [
    "Profiles: one for each Google account, with its own widgets, notes and settings.",
    "The Notch: a small bar on web pages with your timer and next event. You can turn it off in Settings.",
    "New widgets: Tasks, Page Watcher and Subscriptions. All widgets now resize.",
    "New looks: Solid color themes, Retro in place of Comic and a hand drawn Paper.",
    "Routines and Flows for repeat work. Look Away breaks now cover any page.",
  ],
  highlights: [
    {
      group: "Profiles and sync",
      items: [
        "A profile is one Google account and its own new tab: widgets, layout, notes, tasks and settings. Switch with one tap.",
        "Each profile syncs by itself through your Google Drive, and you can go back to an earlier day.",
        "See how much unread mail a profile has, if you turn it on. Only the number is read.",
      ],
    },
    {
      group: "Notch",
      items: [
        "A thin bar at the edge of web pages with your focus timer, next event, tasks, weather, what is playing and top sites.",
        "Save a page to Pocket or watch it for changes from the bar.",
        "It is on after the update. Move it to any edge, hide it on chosen sites or turn it off in Settings.",
      ],
    },
    {
      group: "Widgets",
      items: [
        "New: Tasks, Page Watcher to tell you when a page changes and Subscriptions to total what you pay.",
        "Resize any widget. Each size shows what fits.",
        "Expressive weather is redone: the day in one sentence over a moving sky.",
        "Events read like an agenda with their details, and you can edit your own.",
        "Type a date in words, like Dec 12th 5am.",
        "The news feed loads headlines by itself, stocks can track what you own and the full screen notes editor is rebuilt.",
      ],
    },
    {
      group: "Looks",
      items: [
        "Four widget styles: Paper, Glass, Retro and Solid. Retro replaces Comic and gives each widget its own color.",
        "Solid comes with color themes like Nord, Dracula and Solarized that reach Focus Mode and notes.",
      ],
    },
    {
      group: "Focus and browsing",
      items: [
        "Your sites sit under the Focus Mode search bar, and the search answers sums as you type.",
        "Look Away breaks come over any website, fading in as fog.",
        "Blocked sites can have a daily limit, and you can lock the list.",
        "Routines open sites, change the look or remind you, on a schedule or a site.",
        "Flows record steps on a site once and play them again.",
      ],
    },
    {
      group: "AI access (Beta)",
      items: [
        "Connect an app like Claude or Cursor to your blocked sites, Pocket and events. It can only read unless you allow changes.",
      ],
    },
    {
      group: "Speed and fixes",
      items: [
        "The new tab loads faster and uses less memory.",
        "Offline, it says so and shows what it saved.",
        "Settings are regrouped and searchable.",
        "Fixes for sync, backup, import, notes losing text and privacy gaps.",
      ],
    },
  ],
  diff: `${GH}/compare/v4.5.0...v5.3.0`,
};

export const releases = [
  latest,
  {
    version: "v5.2.0",
    released: "2026-12-03",
    title: "A notch for everything",
    kind: "feature",
    blurb:
      "The notch grows into a full Dynamic Island: clock and date, weather, pomodoro, top sites, quick actions, tasks, events and bookmarks in one dock. It snaps to any edge, opens with a smoother hover, shows green and yellow status dots and comes with its own settings tab.",
    summary: [
      "Notch Hub: a modular Dynamic Island with clock and date, weather, pomodoro, top sites, quick actions, tasks, events and bookmarks.",
      "Snap-to-edge placement on the top, bottom, left or right, with green and yellow status dots and a smoother hover animation.",
      "A new Notch settings tab that lists every module, so you can enable, disable and reorder them.",
    ],
    highlights: [
      {
        group: "Notch Hub",
        items: [
          "Eight modules share one dock: clock and date, weather, pomodoro, top sites, quick actions, tasks, events and bookmarks.",
          "The collapsed pill keeps your active profile and a row of status dots, and opens into an accordion of the modules you enabled.",
        ],
      },
      {
        group: "Placement and motion",
        items: [
          "The notch snaps to any edge of the window: top, bottom, left or right.",
          "Green and yellow status dots summarise your timer and tasks at a glance, and a reworked hover animation opens the panel.",
        ],
      },
      {
        group: "Settings",
        items: [
          "A new Notch tab lists every module with a toggle and up and down controls, and the order there is the order the dock uses.",
          "Enable, edge and hidden-site controls stay in the same tab as the module list.",
        ],
      },
    ],
    diff: `${GH}/compare/v5.1.0...v5.2.0`,
  },
  {
    version: "v5.1.0",
    released: "2026-12-03",
    title: "A smaller, clearer canvas",
    kind: "feature",
    blurb:
      "A polish release for the newest parts of the canvas: a calmer notch, Routines that show what they do, a Todoist-style Tasks list and quieter Page Watcher and Subscriptions rows. Icons are filled and type is smaller so everything reads at widget size.",
    summary: [
      "Notch: matching icon plates, your profile at a glance, quick Save and Watch buttons and no blocked sites.",
      "Routines: rows that show when they run, what they do and whether they ran, plus templates and an editor that asks for the rule first.",
      "Tasks: round Todoist-style checkboxes, smaller type and an inline add row.",
      "Page Watcher and Subscriptions: two-line rows, filled icons and clearer status.",
    ],
    highlights: [
      {
        group: "Notch",
        items: [
          "A slimmer dock with matching icon plates that reads your active profile at a glance.",
          "Save and Watch sit one click away, and blocked sites never appear in the quick list.",
        ],
      },
      {
        group: "Routines",
        items: [
          "Every row now shows when it runs, what it does and whether it last ran.",
          "Templates start a routine in one step, and the editor asks for the rule before the details.",
        ],
      },
      {
        group: "Tasks",
        items: [
          "Round checkboxes in the Todoist style, smaller type and a new inline row for adding a task.",
        ],
      },
      {
        group: "Page Watcher and Subscriptions",
        items: [
          "Two-line rows with filled icons and a clearer status line on both widgets.",
          "Page Watcher swaps actions in on hover, and Subscriptions keeps a tidy footer total.",
        ],
      },
    ],
    diff: `${GH}/compare/v5.0.0...v5.1.0`,
  },
  {
    version: "v5.0.0",
    released: "2026-11-28",
    title: "Profiles and MCP",
    kind: "feature",
    blurb:
      "Profiles turn the new tab into focused workspaces: one tap swaps your widget layout, focus panels, blocked sites and quiet mode, or a schedule does it for you. And a new MCP server lets AI assistants read your Nepali calendar and NEPSE data, or, with your opt-in, control focus tools on your own device.",
    summary: [
      "Profiles: switch your whole new tab with one tap (widgets, layout, Focus Mode panels, blocked sites and quiet mode), or schedule the switch to happen automatically.",
      "MCP: a remote read-only server for Nepali dates and NEPSE, plus an opt-in local bridge that lets AI apps read your blocklist, Pocket and events and control focus on your device.",
      "Sync: settings, widgets and now profiles sync across devices through a faster sharded format.",
    ],
    highlights: [
      {
        group: "Profiles",
        items: [
          "Five presets (Work, Study, Personal, Research, Quiet) and a full Studio editor for name, colour, icon, blocking, widgets, focus panels, look-away, schedule and strict mode.",
          "One-tap switching from the canvas, Focus Mode or command palette, with undo and a staggered card transition.",
          "Per-profile widget layouts and visibility: arrange once, apply to one profile or all of them.",
          "Schedules switch profiles on chosen days and times, and strict mode locks a profile until you type the disable word.",
        ],
      },
      {
        group: "MCP",
        items: [
          "A remote, read-only MCP server at mcp.undistracted.me with six tools: Nepali date, conversion, monthly calendar, holidays and NEPSE company search and quotes.",
          "An opt-in local bridge (Beta) that pairs AI apps such as Claude and Cursor to your device, so they can list your blocklist, Pocket and events, block a site, save a clip and switch profiles.",
          "A new AI connections tab in Settings and a /mcp page documenting every tool.",
        ],
      },
      {
        group: "Sync",
        items: [
          "Cross-device sync now shards settings, widgets, focus mode, pocket and profiles into separate files, with a one-time automatic migration.",
        ],
      },
      {
        group: "Under the hood",
        items: [
          "The service worker stays lean: the MCP SDK and WebSocket client never enter the extension bundle.",
          "Profile tokens and MCP pairing stay in chrome.storage.local, and the local bridge never sends your data to a server.",
        ],
      },
    ],
    diff: `${GH}/compare/v4.5.0...v5.0.0`,
  },
  {
    version: "v4.5.0",
    released: "2026-11-21",
    title: "Pocket, Note Mode and a site blocker",
    kind: "feature",
    blurb:
      "Pocket saves anything you find, Note Mode turns the new tab into a distraction-free notepad, and a site blocker plus web clipper keep the noise out. Behind them: a reworked appearance panel, anonymous usage analytics and a faster, lighter build.",
    summary: [
      "Pocket: save links, notes and snippets into folders, then pin anything to a countdown face.",
      "Note Mode: a full-screen notepad with an ambient clock, weather and running focus timer.",
      "A site blocker, a web clipper and a reworked appearance panel with five new accents.",
    ],
    highlights: [
      {
        group: "Pocket",
        items: [
          "A new Pocket widget that saves links, text and code snippets into colour-coded folders, with quick actions, a full expanded view and an animated website-group rail.",
          "Pin any event or custom countdown to a countdown face, straight from the Events list or the Countdown expanded view.",
        ],
      },
      {
        group: "Note Mode",
        items: [
          "A full-screen notepad with an ambient clock, weather and a running pomodoro chip that opens a session popup, plus per-widget settings.",
        ],
      },
      {
        group: "Site blocker & web clipper",
        items: [
          "A headline site blocker that blocks distracting sites from the new tab, and a web clipper that saves what you find to Pocket.",
        ],
      },
      {
        group: "Appearance",
        items: [
          "Five new accents, a colour-spectrum ordering, and a Cocoa default after retiring Latte, Teal and Bubblegum.",
          "A reworked Appearance panel with unified segmented controls, depth-lit toggle switches and canvas backgrounds.",
        ],
      },
      {
        group: "Under the hood",
        items: [
          "Anonymous, provider-agnostic usage analytics (disclosed in the privacy policy) and a proxy that routes third-party calls through api.undistracted.me.",
          "Faster widget rendering, a gated countdown tick and isolated photo loading, plus an accessibility pass covering focus traps, keyboard navigation and labelled controls.",
        ],
      },
    ],
    diff: `${GH}/compare/v4.1.0...v4.5.0`,
  },
  {
    version: "v4.1.0",
    released: "2026-11-16",
    title: "A warmer welcome and a public changelog",
    kind: "feature",
    blurb:
      "A refreshed first-run tour, an About panel, a review prompt and a public changelog: the small things that make the extension feel finished.",
    summary: [
      "A fresh first-run welcome that showcases Focus Mode and the dashboard.",
      "An About panel, a review prompt after 10 focus sessions and a public changelog.",
    ],
    highlights: [
      {
        group: "First-run welcome",
        items: [
          "Rewrote the Quick Tour to showcase what the extension actually does now: Focus Mode, the dashboard and the headline features: instead of the old widget picker.",
        ],
      },
      {
        group: "About panel",
        items: [
          "Added an About tab to Settings with the version and links to the website, GitHub, changelog, feedback and support.",
        ],
      },
      {
        group: "What's New & review",
        items: [
          "A one-time \"What's New\" note after updating, and a one-time review prompt after 10 focus sessions.",
          "Widened the Settings dialog so all five tabs fit without squeezing.",
        ],
      },
      {
        group: "Changelog",
        items: [
          "Published a /changelogs release-notes page on the landing site, documenting the full history back to v1.0.0.",
        ],
      },
    ],
    diff: `${GH}/compare/v4.0.2...v4.1.0`,
  },
  {
    version: "v4.0.2",
    released: "2026-11-15",
    title: "International stocks and a quieter tab title",
    kind: "feature",
    blurb:
      "The Stock widget grew beyond NEPSE to search the whole world's exchanges, and the tab stopped announcing itself.",
    highlights: [
      {
        group: "International stocks",
        items: [
          "Search and add tickers from NYSE, NASDAQ, LSE, HKEX, XETRA and more, served through api.undistracted.me.",
          "A new International tab sits beside the NEPSE list: search by name or ticker with live results, same price, change and 3-month sparkline.",
        ],
      },
      {
        group: "New-tab title",
        items: [
          "The page now reads \"New Tab\" in the browser tab, matching Chrome and Firefox's native page instead of \"Undistracted Me\".",
        ],
      },
      {
        group: "Under the hood",
        items: [
          "Two new Cloudflare Pages Functions proxy Yahoo Finance, with retry-on-rate-limit and 5-minute edge caching.",
        ],
      },
    ],
    diff: `${GH}/compare/v4.0.1...v4.0.2`,
  },
  {
    version: "v4.0.1",
    released: "2026-11-14",
    title: "Store packaging",
    kind: "fix",
    blurb:
      "A plumbing release: no user-facing changes, just the fixes that unblocked the store listings.",
    highlights: [
      {
        group: "Chrome Web Store",
        items: [
          "Corrected the manifest key so the built package derives the same extension ID as the live Chrome item: the previous key blocked the upload with a mismatched-ID error.",
        ],
      },
      {
        group: "Firefox Add-ons",
        items: [
          "Submitted v4.0.1 to AMO (listed). v4.0.0 was already live, so a version bump was required to resubmit.",
        ],
      },
    ],
    diff: `${GH}/compare/v4.0.0...v4.0.1`,
  },
  {
    version: "v4.0.0",
    released: "2026-11-14",
    title: "The ground-up rewrite",
    kind: "rewrite",
    blurb:
      "Sixteen months of work, shipped at once. The extension pairs a cinematic Focus Mode with a fully customisable drag-and-drop Dashboard, rebuilt on a modern stack with a new backend and landing site.",
    highlights: [
      {
        group: "Focus Mode",
        items: [
          "A cinematic full-screen clock with a curated-photos or custom-URL background, a configurable clock face and greeting and glass-card styling.",
          "Pomodoro timer, ambient rain and white noise and Google Tasks kept front and centre.",
          "Cross-device background sync.",
        ],
      },
      {
        group: "Dashboard",
        items: [
          "A drag-and-drop, resizeable widget grid with per-breakpoint layouts that persist.",
          "17 widgets: Clock, Date Today, Progress, Countdown, Upcoming Events, Calendar, Pomodoro, Notes, Weather, Bookmark, Quick Access, Media, Stock, Occasions, Dailys, News Feed and Expense Tracker.",
          "Nepali (Bikram Sambat) dates throughout.",
        ],
      },
      {
        group: "Stack & architecture",
        items: [
          "Migrated from webpack + Preact to Vite 8 + React 19, with a Tailwind CSS v4 design system and Zustand state.",
          "Backend moved from Vercel to Cloudflare Pages Functions at api.undistracted.me.",
          "Cross-device sync of settings, widgets, focus-mode background and notes via GitHub Gist.",
          "Landing site rebuilt in Astro with SEO, Nepali typography and live stats.",
        ],
      },
      {
        group: "Security & fixes",
        items: [
          "Removed the shipped client-side API key in favour of a strict Origin allow-list, plus KV-backed rate limiting and RSS SSRF hardening.",
          "Tokens and PII moved to chrome.storage.local: never localStorage.",
          "Fixed relative-time across day boundaries and 403s caused by over-strict Origin gating; removed the Motion (orb) background.",
        ],
      },
    ],
    diff: `${GH}/compare/v.2.3.3...v4.0.0`,
  },
  {
    version: "v2.3.3",
    released: "2026-07-01",
    title: "Bikram Sambat calendar fix",
    kind: "fix",
    blurb: "Corrected the month counts for 2083 BS.",
    highlights: [
      { group: "Calendar", items: ["Fixed the number of days in the months of 2083 BS."] },
    ],
    diff: `${GH}/compare/v2.3.2...v.2.3.3`,
  },
  {
    version: "v2.3.2",
    released: "2025-05-15",
    title: "Bikram Sambat calendar fix",
    kind: "fix",
    blurb:
      "Corrected the days-per-month table for the 2082 BS and 2083 BS years.",
    highlights: [
      {
        group: "Calendar",
        items: [
          "Fixed the number of days in each month for 2082 BS and 2083 BS. Marked as a temporary fix: the rewrite landed the proper solution later.",
        ],
      },
    ],
    diff: `${GH}/compare/v2.3.1...v2.3.2`,
  },
  {
    version: "v2.3.1",
    released: "2024-06-15",
    title: "English & Nepali",
    kind: "feature",
    blurb:
      "The extension learned to speak both languages, and picked up a proper Nepali typeface.",
    highlights: [
      {
        group: "Language",
        items: [
          "Added English and Nepali language switching across the whole extension.",
          "Shipped the Akshar Nepali font (weights 500–700), with thanks to anepali.com.",
          "Modularised every format string so both languages render correctly.",
        ],
      },
      {
        group: "Polish",
        items: [
          "Settings now persist via localStorage.",
          "The Nepali miti shows directly in the extension icon.",
          "Made the settings popup glassmorphic and split the components into modules.",
          "Fixed the months array for 2081 BS.",
        ],
      },
    ],
    diff: `${GH}/compare/v2.2.0...v2.3.1`,
  },
  {
    version: "v2.2.0",
    released: "2024-06-09",
    title: "React rewrite",
    kind: "rewrite",
    blurb: "A second framework migration: Vue gave way to React.",
    highlights: [
      {
        group: "Migration",
        items: [
          "Migrated the codebase from Vue to React.",
          "Removed unused styling libraries and utility classes.",
          "Performance improvements, including lighter linear-gradient rendering.",
        ],
      },
    ],
    diff: `${GH}/compare/v2.1.2...v2.2.0`,
  },
  {
    version: "v2.1.2",
    released: "2024-05-13",
    title: "Manifest V3",
    kind: "breaking",
    blurb:
      "Moved the extension onto Chrome's Manifest V3 ahead of the MV2 deprecation.",
    highlights: [
      {
        group: "Migration",
        items: [
          "Upgraded from Chrome Manifest V2 to V3.",
          "Bumped several dependencies and libraries to their latest versions.",
        ],
      },
    ],
    diff: `${GH}/compare/v2.1.0...v2.1.2`,
  },
  {
    version: "v2.1.0",
    released: "2022-10-30",
    title: "Polish",
    kind: "feature",
    blurb: "A refreshed icon and a cleaner release process.",
    highlights: [
      {
        group: "Changes",
        items: [
          "Refreshed the default icon (artwork via freepik.com).",
          "Added a script to bundle the extension as a zip for distribution.",
          "Bumped dependencies to their latest versions.",
        ],
      },
    ],
    diff: `${GH}/compare/2.0.0...v2.1.0`,
  },
  {
    version: "v2.0.0",
    released: "2020-11-12",
    title: "The Vue rewrite",
    kind: "rewrite",
    blurb:
      "The first big migration: from vanilla JavaScript to Vue, and a 30% smaller package.",
    highlights: [
      {
        group: "Migration",
        items: [
          "Migrated the codebase to Vue.js.",
          "Fixed the date not updating after the day rolled over.",
          "Added new loading animations.",
          "Reduced the extension size by 30%.",
        ],
      },
    ],
    diff: `${GH}/compare/v1.0.3...2.0.0`,
  },
];

export const latestVersion = latest.version;
