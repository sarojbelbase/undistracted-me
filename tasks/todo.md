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

## Checkpoints
- [x] After Phase 1: `bun run build` green, no new console errors
- [x] After Phase 2: `bun run test:unit` green, each feature manually verified
- [x] Complete: `bun run build` green, `bun run test:unit` 2067/2067 pass

## Deferred / follow-ups (documented, not in scope)
- [ ] Tasks → countdown pinning (T6 left `// TODO(tasks)`; T7 built the shared infra to reuse)
- [ ] Routines: SW-mirrored schedule triggers, location/app/battery triggers, icon/color pickers (T8 `// TODO(routines)`)
- [ ] Occasions pinning (T7 scoped to Events; occasions has no pin affordance today)
