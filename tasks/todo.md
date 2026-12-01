# Todo

## Phase 1: Small fixes (parallel)
- [x] T1  Remove note-title focus outline (flash)
- [x] T4  Fix widget options menu icon/text size + settings duplicate (pro)
- [x] T5  Countdown fills full widget space (flash)
- [x] T9  Revert settings panel to expanded width/height (flash)

## Phase 2: Feature work (parallel)
- [x] T2  Fix pomodoro freeze in Note Mode (pro)
- [x] T3  Stock watchlist + WACC + P/L + expanded mode (pro)
- [x] T6  Port Google Tasks to canvas widget (pro)
- [x] T8  Profile Studio expanded dialog + Routines (pro)

## Phase 3: Cross-cutting polish
- [x] T7  Smart countdown pinning + already-pinned indicators (pro)

## Extra
- [x] T10 Note-mode first-paint optimization (react-guru)

## Follow-ups (post-wave)
- [x] F1  Tasks + Occasions pin-to-countdown (pro)
- [x] F2  Routines location + battery triggers + icon/color pickers (pro)

## Remaining / needs a decision
- [ ] Routines SW-mirrored schedule triggers (fire with the tab closed) + app/URL trigger
      — architecturally involved: the service worker cannot reach the React/Zustand
      stores, so it can only fire `notify` and `activateProfile` actions; the rest
      (setWidgetVisibility, applyLayout, setTheme, toggleFocusSetting, fetchJson,
      embedUrl) need the page open.
