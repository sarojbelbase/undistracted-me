# Flows control flow: if/else and for-each blocks

Status: proposed (awaiting approval)
Date: 2026-12-10
Feature: Flows (5.4.0)

## Intent and why

Flows today are a flat, ordered list of eight step kinds (`goto`, `click`,
`type`, `select`, `check`, `key`, `wait`, `handoff`) that always run top to
bottom. Users need the automation to branch and repeat so it can handle real
work, for example on the Nepali share registry:

- fill every available IPO application, not just the first one
- only click a button when it is actually present
- compare a status or balance against a value before acting

This adds two block step types to the existing flow model: an `if` block (with
an optional `else`) and a `for each` block (loop over repeating elements).

## Goals

1. `if` block: run one branch when a condition holds, the other when it does
   not. Conditions are: an element is present / absent / checked, or an
   element's text or value equals / contains / does not equal / does not
   contain a typed value.
2. `for each` block: run its body once per matching element, with the body
   scoped to the current repetition (fill row 1, then row 2, then row 3).
3. Author everything in the Flow editor by wrapping already-recorded steps. The
   recorder stays unchanged and records flat steps as it does today.
4. Conditions and loops name their element by pointing at a recorded step, never
   by typing a selector.
5. Existing flat flows keep working exactly as they do today (a flat flow is
   just a flow whose steps are all leaves).

## Non-goals

- No recorder change. The recorder never guesses loops or branches.
- No hand-authored CSS selectors in the UI.
- No arbitrary scripting language. Conditions are a fixed, small set.
- No background/headless execution changes beyond what already exists.

## Anti-goals

- A wrong guess that silently does the wrong thing. Conditions and loops must be
  explicit and inspectable in the editor.
- Unbounded nesting that makes a flow unreadable or a run unbounded.
- Breaking existing recorded flows or their encrypted storage format (the
  payload stays `{ v, startUrl, steps }`, with `steps` now able to nest).

## Constraints (repo rules, non-negotiable)

- Runtime is Preact via `preact/compat`. No `StrictMode` assumptions, no
  `use()` or `useOptimistic`.
- `schema.js` is pure (no DOM, no React, no chrome) and shared by recorder,
  player, service worker and editor. The step model must stay pure.
- Selector strings only ever reach `querySelector`/`querySelectorAll` inside
  try/catch. No `eval`, no `Function`, no HTML parsing of step data.
- Styling uses the `--w-*` CSS vars and the `w-*` typography classes. No
  hardcoded colors that break dark mode.
- Reuse shared UI primitives (`Modal`, `AddDialogHeader`, `Button`, `Input`,
  `Select`, `Toggle`, `IconButton`, `IconTile`, `SortableList`, `SectionLabel`).
- No em-dash characters anywhere. No Oxford comma.
- Icons come from the existing `app/icons` set (no emoji).
- Flow values stay encrypted at rest through `flowsStorage`; the editor only
  ever touches decrypted payload through `getFlow`/`saveFlow`.

## Approaches

### A. How control flow gets created

- **Editor wrap (chosen).** Record flat steps, then in the editor select a
  contiguous group and wrap it in an `if` or `for each` block. Explicit,
  inspectable, and the user stays in control.
- **Recorder auto-detect (rejected).** The recorder would guess when the user is
  looping or branching. It cannot know intent (two identical clicks may mean
  two different things), so it would produce wrong loops.

### B. How a loop names its repeating container

- **Auto-derive at run time (chosen).** The user points the `for each` block at
  one recorded step whose element repeats (the anchor). At run time the player
  finds all matches of the anchor and derives the repeating container (the
  nearest ancestor that contains exactly one anchor match and repeats across
  the list), then scopes the body to each container. Zero extra authoring.
- **Manual container pick (rejected).** An extra "identify the repeating box"
  capture step. More accurate but extra work; rejected in favour of auto-derive.

### C. Who executes the nested steps

- **Runner-driven with player primitives (chosen).** The service-worker runner
  keeps owning iteration, progress, handoff, stop and the timeout watchdog. It
  walks the step tree with an explicit stack. For DOM questions it calls small
  new player primitives: evaluate a condition, and gather loop info (match count
  plus container selector). Leaf steps are sent one per `executeScript` as
  today, now with an optional scope.
- **Player-recursive (rejected).** The player would execute a whole block inside
  one injected call. This breaks the existing handoff round-trip, the Stop
  button, per-step progress and the watchdog, because `executeScript` is one
  shot and the player cannot await the service worker mid-block.

## The model

### Step types

Add two types to `STEP_TYPES` in `app/flows/schema.js`.

```js
// if: run `then` when the condition holds, otherwise `else` (optional).
{
  id, type: 'if', origin, label,
  condition: { kind, target, op?, value?, checked? },
  then: [ /* steps */ ],
  else: [ /* steps */ ],   // optional, defaults to []
}

// each: run `body` once per element matching `target`.
{
  id, type: 'each', origin, label,
  target,                 // the anchor: one repeating element's target
  body: [ /* steps */ ]
}
```

A step is now `leaf | if | each`. Leaves are the existing eight kinds. `if`
and `each` contain child step lists, so `steps` becomes a tree. A flat flow is
unchanged: every step is a leaf.

### Conditions

`condition.kind` is one of:

- `exists`  - the element is present (and not hidden/disabled, same probe as a
  normal step). `op` and `value` are absent.
- `absent`  - the element is not present. `op` and `value` are absent.
- `text`    - the element's visible text, compared with `op` and `value`.
- `value`   - the element's value (inputs and selects), compared with `op` and
  `value`.
- `checked` - the element's checked state, for checkboxes and radios.
  `condition.checked` is a boolean; `op` and `value` are absent.

`condition.op` is one of `equals`, `contains`, `not_equals`, `not_contains`.
`condition.target` is the standard target descriptor reused from a recorded
step (its `sel`, `tag`, `name`, `text`, `role`).

A comparison condition whose target does not resolve evaluates to `false`
(never an error). Matching is case-insensitive after collapsing whitespace.

For a checkbox or radio input, `value` compares the checked state, because the
element's `value` attribute is almost never what the user means. Use `checked`
when the intent is explicit.

### Element selection ("point at a step")

Both the `if` condition and the `for each` anchor name their element by
referencing a step. In the editor the user picks a recorded step from a
dropdown that lists steps by their human label (`Click "Apply now"`,
`Type in "Amount"`). The referenced step's `target` is copied into the
condition or the anchor at wrap time. If the referenced step is later deleted
or edited, the block keeps its copied target (it does not silently change), and
the editor shows the element's stored name so the user can still tell what it
points at.

### Limits

- `MAX_STEPS` (200) now counts every step in the tree, leaves and blocks alike,
  after flattening. `stepCount` in metadata uses the same flattened count.
- New `MAX_NESTING = 8`: blocks may nest up to eight deep. Deeper input is
  normalized away (the inner blocks are dropped, matching how invalid steps are
  dropped, never repaired).
- `MAX_FLOW_BYTES` (100,000) and the `type`/`select` value caps are unchanged;
  the encrypted payload is still `{ v, startUrl, steps }`.
- `MAX_SELECTORS` (5) per target is unchanged and applies to the condition and
  anchor targets too.

### Normalization

`normalizeStep` becomes recursive. `normalizeFlow` walks the tree, applying the
nesting and flattened-count limits. `normalizeStep` rejects:

- an `if` with an invalid condition (unknown kind, missing target, missing
  `op`/`value` on a comparison, unknown `op`), or with both `then` and `else`
  empty,
- an `each` with no target or an empty body,
- a `handoff` step inside any block (a "your turn" step cannot sit inside an
  automatically iterating loop or branch),
- a `goto` step anywhere inside an `each` body, transitively (a `goto` nested
  inside an `if` that sits inside the loop still counts), and
- any step with `nav: true` anywhere inside an `each` body, transitively, since
  a navigating click is a navigation like a `goto`.

`goto` and `nav: true` remain allowed inside an `if` branch that is not under
an `each`, because a conditional navigation is legitimate and the runner
already waits for load after it.

An invalid child step is dropped, not repaired, consistent with the existing
normalizer philosophy.

## Semantics

### Runner execution

`executeRun` in `app/flows/runner.js` walks the tree with an explicit stack of
frames. Each frame is a step sequence with a cursor, plus an optional scope
(a list of `{ selector, index }` pairs for nested loops, outermost first).

- A leaf step executes exactly as today, via `playStepInTab`, now carrying the
  current scope.
- An `if` block asks the player to evaluate its condition (new primitive, below)
  in the current scope, then pushes the chosen branch as a new sequence frame.
- An `each` block asks the player for loop info (match count and container
  selector) in the current scope, then, for each match index, pushes the body as
  a new sequence frame scoped to `{ containerSelector, index }`. Zero matches
  means the body is skipped, not an error.

Progress and failure reporting keep using a flat index: the runner maintains a
pre-order leaf counter so "Running 5 of 20" and "Failed at step 5" still mean
one concrete leaf step. The editor maps a flat leaf ordinal back to its tree
path with the same pre-order walk, and the run "total" counts every leaf in
every branch, so the bar may show a total larger than any single execution
path.

### Timing (waiting for async content)

Conditions and the loop anchor poll for their element, matching how a normal
step waits, so slow or async-rendered content is not missed:

- `exists`, `text`, `value` and `checked` poll up to the flow's per-step
  `waitMs` for the target to appear, then evaluate. A target that never
  appears makes the condition `false`.
- `absent` is a single check against the current DOM (no wait). It is the one
  asymmetric case: waiting up to 30 seconds to confirm something never appeared
  would stall the run. To express "wait until something disappears", put a
  `wait` step before the `if`.
- `__umFlowLoop` polls for the first anchor match up to `waitMs`, then counts.
  Zero matches after the wait means the body is skipped.

### Scoping rules

When a scope is present (inside a loop), the recorded targets are
document-absolute, so they cannot be resolved by `container.querySelector`
directly: a `css` path starts at `body` or an `id`, and an `id`/`data-testid`
candidate is unique to the whole document. Scoped resolution therefore uses
only the relative candidates (`text`, `role`, `aria`, `name`, `ph`) and drops
the document-anchored ones (`tid`, `id`, `css`). Text matching runs within the
container's subtree. A body step whose target has no relative candidate fails
with `not_found` inside the loop; the editor warns about this when wrapping
(see below). The scope is applied outermost first, and an empty scope resolves
against `document` exactly as today. Shadow-root traversal still applies.

### New player primitives

`app/content/flowPlayer.js` gains two functions exposed alongside
`__umFlowPlay`:

- `__umFlowEval(condition, scope)` returns `true`/`false`, resolving the
  condition's target within the scope (per the scoping rules) and applying the
  comparison.
- `__umFlowLoop(anchorTarget, scope)` returns `{ count, container }`. Matches
  are enumerated with the anchor's shareable candidates (`text` with its index
  ignored, then `role`, `aria`, `name`, `ph`), because the recorded target is
  uniqueness-biased and its `tid`/`id`/`css` candidates match one element only.
  If the anchor has no shareable candidate, `count` is 1 (the loop runs once).
  `container` is a selector for the repeating container, derived by walking up
  from the first anchor match to the nearest ancestor that contains exactly one
  anchor match and whose structural selector matches `count` elements total.

Conditions and anchors are read-only probes: they read the DOM and never
mutate it, so they carry no `origin` guard (a wrong-page probe just returns
`false` or `count` 0). Leaf steps keep their existing `origin` guard.

### Loop stability

The container set is captured once (count plus container selector), then the
body re-resolves `{ containerSelector, index }` against the live DOM each
iteration. If the list changes shape mid-loop (the motivating IPO case can
remove a row after it is acted on), index-based re-resolution may act on the
wrong row. The runner guards against the list shrinking: if the indexed
container no longer exists on a later iteration, the loop ends early without
error, instead of silently acting on a shifted row. Reordering without a size
change is not detected and is accepted as a limitation; the primary use case
(apply to each of a static list) is unaffected.

### Failures inside blocks

A failed leaf inside a block fails the whole run exactly as a top-level failure
does today: the run stops, the bar shows the reason, and the tab is left open.
The failure's flat index is reported.

## Editor UX

`app/components/settings/flows/FlowEditor.jsx`:

- The steps list becomes a tree. `if` and `each` blocks render as collapsible
  containers (an icon tile, a label like "If: present" or "For each: Apply
  now", the child steps indented, and a Remove that removes the whole block).
- "Wrap in If" and "Wrap in For each" actions turn a contiguous selection of
  steps into a block. "Unwrap" restores the children to the parent list.
- Condition authoring is a short inline form: pick the element (a dropdown of
  recorded steps by label), pick the kind (present / absent / text / value /
  checked), and, for text/value, pick the operator and type the value. For
  checked, pick checked / unchecked.
- `for each` authoring picks the anchor element from the same dropdown.
- When wrapping, the editor warns if the anchor or any body step has no
  shareable (relative) candidate, since that element cannot be enumerated or
  scoped inside the loop.
- Reordering: existing flat drag-reorder keeps working at each level. Moving a
  step into or out of a block is done through Wrap/Unwrap, not free drag across
  block boundaries, to keep the interaction predictable in this first pass.
- `stepLabels.js` gains an icon and a noun for `if` and `each` (from the
  existing `app/icons` set), plus a label like `If: "Apply now" is present` and
  `For each: "Apply now"`.

## Decisions made by the user

1. Author control flow in the editor by wrapping recorded steps (not
   auto-detecting in the recorder).
2. Auto-derive the loop container at run time (no manual container pick).
3. Conditions and loops name their element by pointing at a recorded step.

## Decisions settled by the builder

These resolve the six gaps the builder-check review raised. Each is a call I
made; say the word if you want any of them changed.

1. **Anchor match enumeration.** A recorded anchor target is uniqueness-biased,
   so `__umFlowLoop` enumerates matches with its shareable candidates (`text`
   first, then `role`/`aria`/`name`/`ph`) and ignores `tid`/`id`/`css`. If the
   anchor has no shareable candidate, the loop runs once.
2. **Scoped resolution.** Inside a loop, body steps resolve with relative
   candidates only (`text`/`role`/`aria`/`name`/`ph`); document-anchored
   `tid`/`id`/`css` candidates are dropped. A body step with none of those fails
   as `not_found`, and the editor warns at wrap time.
3. **Condition timing.** `exists`/`text`/`value`/`checked` poll up to `waitMs`;
   `absent` is a single check (no wait), so "wait until gone" needs a preceding
   `wait` step. The loop count polls for the first anchor match up to `waitMs`.
4. **Loop stability.** The container set is captured once and re-resolved by
   index; if the list shrinks, the loop ends early without error. Reordering
   without shrinking is an accepted limitation.
5. **Navigation rules.** `goto` and `nav: true` are banned transitively inside
   an `each` body, and allowed inside an `if` branch that is not under an
   `each`. Conditions and anchors stay read-only with no origin guard.
6. **Added a `checked` condition kind** (and `value` on a checkbox compares its
   checked state), so "act only if this box is already ticked" is expressible.

## Left to the builder

- The exact `if`/`each` icons and the wording of the editor's condition form,
  from the existing icon set and voice rules.
- Whether `wrap` selection supports wrapping a single step, and the exact
  keyboard interaction for the nested tree (tab order, arrow keys), following
  the existing `SortableList` patterns.
- The precise selector-building used for the derived container, reusing the
  existing `buildCssPath`/`countMatches` machinery but matching all elements
  rather than requiring uniqueness.

## Out of scope

- Recorder changes of any kind.
- Break/continue, while loops, arithmetic or multi-condition logic (AND/OR).
- Handoff or goto inside blocks beyond the normalization rules above.
- Background/unattended changes beyond the existing `allowUnattended` flag.
