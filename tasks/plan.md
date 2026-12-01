# Implementation Plan: Goal-Based Delivery (fixes + widgets + Profile Studio)

## Overview

Eight feature/fix items across the Undistracted Me extension, delivered in
dependency-ordered waves. Fixes (note title outline, pomodoro freeze, widget
options menu, countdown spacing, settings panel size) are small and parallelizable;
the widget work (stock watchlist/WACC/expanded mode, Google Tasks canvas port,
smart pinning) reuses existing shared primitives; and the Profile Studio upgrade
(adds Samsung Modes-and-Routines-style automation) is the largest architectural
piece.

## Architecture Decisions

- **Reuse, don't reinvent.** Every widget/expanded-view change builds on the
  shared primitives in `app/components/ui/` (Button, IconButton, EmptyState,
  ExpandedShell, WidgetHeader, AddDialogHeader, ListPanel) and the `.pocket-*`
  expanded shell. New widget work follows `.docs/WIDGET-BUILDING.md` (6
  registration touchpoints, shared primitives only).
- **Stock holdings live in per-widget settings** (`useWidgetSettings`), not a new
  global store: holdings are per-stock-instance data. Pure WACC/PnL math goes in
  `stock/utils.js` as unit-testable functions.
- **Google Tasks port** extracts the Focus-Mode task row + CRUD into shared
  `app/components/ui/` + a shared hook, then a new `tasks` widget reuses them.
  Local tasks get a small localStorage-backed store (Google + Local categories).
- **Routines = a new first-class profile feature.** Modeled on Samsung
  Modes-and-Routines: `routine { id, name, enabled, trigger, actions[] }`.
  Triggers (Phase 1): manual, time-schedule, profile-activation, location (city).
  Actions (Phase 1): switch profile, show/hide widgets, apply layout, set theme,
  fetch-JSON display, embed URL, notify, toggle focus settings. A new
  "Routine feed/embed" display lives behind the fetch/embed actions.
- **Smart pinning** centralizes target selection in `useCountdownPin`: 0 countdowns
  → no-op, 1 → pin silently, 2+ → a chooser dialog. A "pinned elsewhere" indicator
  is added to events/occasions rows.

## Model routing (per `.docs/COST-ROUTING.md`)

- flash (`deepseek/deepseek-flash`): T1, T5, T9 (mechanical CSS/layout).
- pro (`deepseek/deepseek-v4-pro`): T2, T3, T4, T6, T7, T8 (bug hunting, new
  features, cross-cutting UX, architecture).

## Task List

### Phase 1: Small fixes (parallel, disjoint files)

- [ ] T1  Remove note-title focus outline (flash)
- [ ] T4  Fix widget ⋯ options menu icon/text size + settings duplicate (pro)
- [ ] T5  Countdown fills full widget space (overlay the list button) (flash)
- [ ] T9  Revert settings panel to full expanded width/height (flash)

### Phase 2: Feature work (parallel, disjoint files)

- [ ] T2  Fix pomodoro freeze in Note Mode (pro)
- [ ] T3  Stock watchlist + WACC + P/L + expanded mode (pro)
- [ ] T6  Port Google Tasks to a canvas widget (pro)
- [ ] T8  Profile Studio expanded dialog + Routines (pro)

### Phase 3: Cross-cutting polish

- [ ] T7  Smart countdown pinning + "already pinned" indicators (pro)

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Pomodoro freeze root cause is subtle (unmounted widget + wall-clock `endTime`) | Med | T2 investigates `readPomodoro`/`usePomodoroPresence` and completion side-effects; reproduce via a running timer then entering Note Mode |
| Stock WACC needs NEPSE LTP already available | Low | LTP already fetched by `useStocks`; WACC is pure math on holdings |
| Routines scope creep | High | Phase-1 trigger/action set is fixed; deferred triggers/actions are listed but not built |
| Parallel file conflicts | Med | Wave 1 and Wave 2 tasks own disjoint files; T7 runs after T5 |

## Open Questions

- None blocking. T4 ("settings duplicate") and the exact pomodoro freeze
  mechanism are investigated by the owning subagent and reported back.
