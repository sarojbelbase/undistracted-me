# Flows control flow (if/else and for-each) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `if`/`else` and `for each` block steps to Flows, authored by wrapping recorded steps in the editor and executed by the service-worker runner with two new player primitives.

**Architecture:** The step model in `schema.js` becomes a tree (leaves plus `if` and `each` blocks) with recursive normalization. `selectors.js` gains scoped resolution and anchor enumeration (relative candidates only inside a loop). `flowPlayer.js` exposes `__umFlowEval` and `__umFlowLoop`; `runner.js` walks the tree with an explicit stack. The editor renders the tree and wraps/unwraps.

**Tech Stack:** Preact (via `preact/compat`), Zustand, Vite 8, Vitest (jsdom) + Playwright, Bun.

**Spec:** `.docs/DESIGN-FLOWS-CONTROL.md` (approved 2026-12-10, "Approve as-is").

## Global Constraints

- Runtime is Preact via `preact/compat`. No `StrictMode`, no `use()`/`useOptimistic`. Never `setState` inside an updater; never write to localStorage/refs during render.
- `schema.js` stays pure: no DOM, no React, no chrome, no `eval`/`Function`. Selector strings only reach `querySelector`/`querySelectorAll` inside try/catch.
- Styling uses the `--w-*` CSS vars and `w-*` typography classes. No hardcoded colors that break dark mode.
- Reuse `app/components/ui/` primitives (Modal, AddDialogHeader, Button, Input, Select, Toggle, IconButton, IconTile, SortableList, SectionLabel). Do not hand-roll.
- No em-dash characters. No Oxford comma. Icons from `app/icons` (no emoji).
- Flow values stay encrypted at rest via `flowsStorage`; the editor only touches decrypted payload through `getFlow`/`saveFlow`.
- `MAX_STEPS = 200` counts flattened steps; `MAX_SELECTORS = 5`; `MAX_VALUE_CHARS = 2_000`; `MAX_NESTING = 8`; `STEP_TYPES` order is `['goto','click','type','select','check','key','wait','handoff','if','each']`.
- Commands: `bun run test:unit`, `bun run test:unit -- tests/unit/flows/<file>`, `bun run build`, `bun run test -- flows-ui`. Package manager is Bun.

## Review Focus

1. **Anchor with no shareable candidate** (only a unique `id`/`css`/`tid`): the loop must run exactly once and the editor must warn at wrap time. → Task 2 `enumerateAnchor` test + Task 5 editor warning.
2. **Body step inside a loop whose target has only document-anchored candidates**: must resolve nothing and fail `not_found`, never act on the wrong element; editor warns at wrap time. → Task 2 `probeScopedTarget` test + Task 5 editor warning.
3. **`absent` on a slow async element**: single-shot, returns `true` immediately (no 30s stall). The flow author must place a `wait` step first. → Task 3 `evaluateCondition` test.
4. **A list that shrinks mid-loop**: the scoped `{ selector, index }` no longer resolves, so the body's first step fails `not_found` and the run stops, instead of acting on a shifted row. → Task 2 `probeScopedTarget` out-of-range index test.
5. **`goto` or `nav:true` authored under an `each`** (transitively, e.g. via a hand-built flow): normalization drops it. → Task 1 `normalizeStep` test.

---

### Task 1: Schema model, normalization and flattening

**Files:**
- Modify: `app/flows/schema.js`
- Modify: `app/flows/flowsStorage.js:190-206` (the `saveFlow` `stepCount` line)
- Test: `tests/unit/flows/schema.test.js`, `tests/unit/flows/flowsStorage.test.js`

**Interfaces:**
- Consumes: `sanitizeUrl` (existing), `normalizeTarget`, `cleanLabel`, `normalizeOrigin`, `newStepId`, limits (existing in `schema.js`).
- Produces (all exported from `app/flows/schema.js`):
  - `export const MAX_NESTING = 8;`
  - `export const CONDITION_KINDS = ['exists','absent','text','value','checked'];`
  - `export const CONDITION_OPS = ['equals','contains','not_equals','not_contains'];`
  - `export function normalizeCondition(raw) -> ({kind,target,op?,value?,checked?} | null)`
  - `export function flattenSteps(steps) -> object[]` (pre-order, blocks and leaves alike)
  - `export function normalizeStep(input, opts?) -> (object | null)` where `opts = { depth?: number, underEach?: boolean, inBlock?: boolean }` (all default falsy; existing single-arg callers keep working)
  - `normalizeFlow(input) -> ({v:1,startUrl:string,steps:object[]} | null)` unchanged signature, steps now a tree.

Step shapes after normalization:
```js
{ id, type:'if',  origin, label, condition, then:[...], else:[...] }  // else always present (may be [])
{ id, type:'each', origin, label, target, body:[...] }
```

- [ ] **Step 1: Write the failing tests** in `tests/unit/flows/schema.test.js` (add a `describe('control flow')` block). Use the existing `const target = { sel: [{ k: 'id', v: '#email' }], tag: 'input', name: 'Email' };`.

```js
describe('control flow', () => {
  const cond = { kind: 'exists', target };
  it('normalizes a valid if step with both branches', () => {
    const step = normalizeStep({
      id: 's_if1', type: 'if', origin: 'https://example.com', label: 'If present',
      condition: cond, then: [{ type: 'click', target }], else: [{ type: 'wait', ms: 1000 }],
    });
    expect(step).toMatchObject({ id: 's_if1', type: 'if' });
    expect(step.condition).toEqual(cond);
    expect(step.then).toHaveLength(1);
    expect(step.else).toHaveLength(1);
  });

  it('drops an if with an unknown condition kind or empty branches', () => {
    expect(normalizeStep({ type: 'if', condition: { kind: 'bogus', target }, then: [{ type: 'click', target }] })).toBeNull();
    expect(normalizeStep({ type: 'if', condition: cond, then: [], else: [] })).toBeNull();
  });

  it('normalizes a valid each step', () => {
    const step = normalizeStep({ type: 'each', target, body: [{ type: 'click', target }] });
    expect(step).toMatchObject({ type: 'each' });
    expect(step.body).toHaveLength(1);
  });

  it('drops handoff steps inside any block', () => {
    const step = normalizeStep({ type: 'if', condition: cond, then: [{ type: 'handoff', label: 'You' }], else: [{ type: 'click', target }] });
    expect(step.then).toHaveLength(0);
    expect(step.else).toHaveLength(1);
  });

  it('drops goto and nav:true transitively under each', () => {
    const step = normalizeStep({
      type: 'each', target,
      body: [{ type: 'if', condition: cond, then: [
        { type: 'goto', url: 'https://x.com' },
        { type: 'click', target, nav: true },
        { type: 'click', target },
      ] }],
    });
    expect(step.body[0].then.map((s) => s.type)).toEqual(['click']);
  });

  it('drops blocks nested beyond MAX_NESTING', () => {
    let step = { type: 'click', target };
    for (let i = 0; i < MAX_NESTING + 2; i += 1) step = { type: 'if', condition: cond, then: [step] };
    const out = normalizeStep(step);
    expect(flattenSteps([out]).length).toBeLessThanOrEqual(MAX_NESTING + 1);
  });

  it('flattens pre-order including blocks', () => {
    const flow = normalizeFlow({
      startUrl: 'https://example.com',
      steps: [{ type: 'if', condition: cond, then: [{ type: 'click', target }, { type: 'wait', ms: 1000 }], else: [{ type: 'click', target }] }, { type: 'click', target }],
    });
    expect(flattenSteps(flow.steps).map((s) => s.type)).toEqual(['if', 'click', 'wait', 'click', 'click']);
  });

  it('caps the flattened step count at MAX_STEPS', () => {
    const steps = Array.from({ length: MAX_STEPS + 20 }, () => ({ type: 'click', target }));
    const flow = normalizeFlow({ startUrl: 'https://example.com', steps });
    expect(flattenSteps(flow.steps)).toHaveLength(MAX_STEPS);
  });
});

describe('normalizeCondition', () => {
  it('keeps exists/absent without op or value', () => {
    expect(normalizeCondition({ kind: 'exists', target })).toEqual({ kind: 'exists', target });
    expect(normalizeCondition({ kind: 'absent', target })).toEqual({ kind: 'absent', target });
  });
  it('requires op and a non-empty value for text/value', () => {
    expect(normalizeCondition({ kind: 'text', target, op: 'equals', value: 'hi' })).toEqual({ kind: 'text', target, op: 'equals', value: 'hi' });
    expect(normalizeCondition({ kind: 'text', target, op: 'nope', value: 'hi' })).toBeNull();
    expect(normalizeCondition({ kind: 'value', target, op: 'equals', value: '' })).toBeNull();
  });
  it('requires a boolean for checked', () => {
    expect(normalizeCondition({ kind: 'checked', target, checked: true })).toEqual({ kind: 'checked', target, checked: true });
    expect(normalizeCondition({ kind: 'checked', target })).toBeNull();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `bun run test:unit -- tests/unit/flows/schema.test.js`
Expected: FAIL. `normalizeStep` rejects the `if`/`each` types (returns null), so `normalizes a valid if step`, `normalizes a valid each step`, the flatten/`MAX_NESTING`/`flattenSteps`/`normalizeCondition` tests error (missing exports `MAX_NESTING`, `flattenSteps`, `normalizeCondition`).

- [ ] **Step 3: Implement the model in `app/flows/schema.js`**

Add the three constants next to the existing limits. Add `normalizeCondition`, `flattenSteps`, and make `normalizeStep`/`normalizeFlow` recursive. Use a mutable budget to cap the flattened count:

```js
function normalizeStepList(list, opts, budget) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    if (budget.n <= 0) break;
    const step = normalizeStep(raw, opts, budget);
    if (step) out.push(step);
  }
  return out;
}

function normalizeBlock(input, type, opts, budget) {
  const id = typeof input.id === 'string' && ID_RE.test(input.id) ? input.id : newStepId();
  const origin = normalizeOrigin(input.origin);
  const label = cleanLabel(input.label);
  const childOpts = { depth: opts.depth + 1, underEach: opts.underEach || type === 'each', inBlock: true };
  if (type === 'if') {
    const condition = normalizeCondition(input.condition);
    const then = normalizeStepList(input.then, childOpts, budget);
    const elseSteps = normalizeStepList(input.else, childOpts, budget);
    if (!condition || (then.length === 0 && elseSteps.length === 0)) return null;
    budget.n -= 1;
    return { id, type, origin, label, condition, then, else: elseSteps };
  }
  const target = normalizeTarget(input.target);
  const body = normalizeStepList(input.body, childOpts, budget);
  if (!target || body.length === 0) return null;
  budget.n -= 1;
  return { id, type, origin, label, target, body };
}
```

`normalizeStep(input, opts = {}, budget = { n: Infinity })`: keep the existing leaf logic unchanged, but first apply the two bans and the block depth guard, and decrement `budget.n` by 1 for each step that survives:

- if `opts.underEach && (type === 'goto' || input.nav === true)` return null;
- if `opts.inBlock && type === 'handoff'` return null;
- if `(type === 'if' || type === 'each')`: return null when `opts.depth >= MAX_NESTING`, else `return normalizeBlock(...)`;
- else run the existing leaf normalization; on success `budget.n -= 1` before returning.

`normalizeFlow(input)`: replace `.slice(0, MAX_STEPS)` with `normalizeStepList(rawSteps, { depth: 0, underEach: false, inBlock: false }, { n: MAX_STEPS })`. The `steps.length === 0` → null guard stays.

`flattenSteps(steps)`: iterative pre-order (avoid recursion depth bugs):
```js
export function flattenSteps(steps) {
  const out = [];
  const stack = [...(Array.isArray(steps) ? steps : [])].reverse();
  while (stack.length) {
    const step = stack.pop();
    if (!step) continue;
    out.push(step);
    if (step.type === 'if') {
      stack.push(...[...step.else].reverse(), ...[...step.then].reverse());
    } else if (step.type === 'each') {
      stack.push(...[...step.body].reverse());
    }
  }
  return out;
}
```

- [ ] **Step 4: Fix the `stepCount` metadata in `app/flows/flowsStorage.js`**

Change `stepCount: payload.steps.length` (line 197) to `stepCount: flattenSteps(payload.steps).length`, and add `flattenSteps` to the existing `import { ... } from './schema.js'`. Add one test in `tests/unit/flows/flowsStorage.test.js`: saving a flow whose payload has one `if` with two leaf children reports `meta.stepCount === 3`.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `bun run test:unit -- tests/unit/flows/schema.test.js tests/unit/flows/flowsStorage.test.js`
Expected: PASS (all control-flow, condition and flatten tests green; existing tests still green).

- [ ] **Step 6: Commit**

```bash
git add app/flows/schema.js app/flows/flowsStorage.js tests/unit/flows/schema.test.js tests/unit/flows/flowsStorage.test.js
git commit -m "feat(flows): add if/each block step model and recursive normalization"
```

---

### Task 2: Scoped resolution and anchor enumeration in selectors

**Files:**
- Modify: `app/flows/selectors.js`
- Test: `tests/unit/flows/selectors.test.js`

**Interfaces:**
- Consumes: `buildCssPath`, `queryAllDeep`, `queryOneDeep`, `textMatches`, `isVisible`, `isEnabled`, `isCovered`, `resolveCandidate` (all module-private in `selectors.js` except `buildCssPath` is already module-private; reuse within the file).
- Produces (exported from `app/flows/selectors.js`):
  - `export function probeScopedTarget(target, scope, doc = document, opts = {}) -> ({el: Element|null, reason: 'not_found'|'covered'|'disabled'|null})`
  - `export function enumerateAnchor(anchorTarget, scope, doc = document) -> ({count: number, container: string|null})`

`scope` is an array of `{ selector: string, index: number }`, outermost first (empty array = document root).

- [ ] **Step 1: Write the failing tests** in `tests/unit/flows/selectors.test.js` (add `describe('scoped resolution and loops')`). Build three identical rows in jsdom:

```js
describe('scoped resolution and loops', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  function rows() {
    document.body.innerHTML =
      '<ul id="list">' +
      '<li><button class="apply">Apply now</button></li>' +
      '<li><button class="apply">Apply now</button></li>' +
      '<li><button class="apply">Apply now</button></li>' +
      '</ul>';
    for (const b of document.querySelectorAll('button')) stubRect(b);
  }
  const textTarget = { sel: [{ k: 'text', v: 'Apply now', i: 0 }], tag: 'button', name: 'Apply now' };
  const idOnlyTarget = { sel: [{ k: 'id', v: '#only' }], tag: 'button' };

  it('resolves a text candidate within the scoped row', () => {
    rows();
    const el = probeScopedTarget(textTarget, [{ selector: '#list > li', index: 1 }], document).el;
    expect(el).toBe(document.querySelectorAll('button')[1]);
  });

  it('drops document-anchored id candidates inside a scope', () => {
    rows();
    const li = document.querySelectorAll('li')[0];
    const btn = li.querySelector('button');
    btn.id = 'only';
    stubRect(btn);
    const scoped = probeScopedTarget(idOnlyTarget, [{ selector: '#list > li', index: 0 }], document);
    expect(scoped.el).toBeNull();
    expect(scoped.reason).toBe('not_found');
  });

  it('reports not_found when the scope index is out of range', () => {
    rows();
    const scoped = probeScopedTarget(textTarget, [{ selector: '#list > li', index: 5 }], document);
    expect(scoped.el).toBeNull();
    expect(scoped.reason).toBe('not_found');
  });

  it('enumerates anchors and derives the repeating container', () => {
    rows();
    const info = enumerateAnchor(textTarget, [], document);
    expect(info.count).toBe(3);
    expect(info.container).toBe('#list > li');
  });

  it('returns count 1 and no container for a single match', () => {
    rows();
    const info = enumerateAnchor({ sel: [{ k: 'id', v: '#only' }], tag: 'button' }, [], document);
    // no shareable candidate: resolves the unique element once, count 1
    const btn = document.querySelectorAll('button')[0];
    btn.id = 'only';
    stubRect(btn);
    expect(info.count).toBe(1);
    expect(info.container).toBeNull();
  });

  it('returns count 0 when the anchor is absent', () => {
    document.body.innerHTML = '<div></div>';
    const info = enumerateAnchor(textTarget, [], document);
    expect(info.count).toBe(0);
    expect(info.container).toBeNull();
  });
});
```

Note: `buildCssPath` anchors at a stable `#id` (`#list`) when `countMatches(doc, '#list') === 1`, so the derived container for `li` is `#list > li` after stripping the trailing `:nth-of-type`. The exact string in the `count 3` test is the contract.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `bun run test:unit -- tests/unit/flows/selectors.test.js`
Expected: FAIL. `probeScopedTarget` and `enumerateAnchor` are not exported.

- [ ] **Step 3: Implement `probeScopedTarget` and `enumerateAnchor` in `app/flows/selectors.js`**

Add a private scope resolver and the two exports. The algorithm that is not obvious:

```js
const RELATIVE_KINDS = new Set(['text', 'role', 'aria', 'name', 'ph']);

function resolveScopeRoot(scope, doc) {
  let root = doc;
  for (const entry of Array.isArray(scope) ? scope : []) {
    const list = queryAllDeep(root, entry.selector);
    if (!list[entry.index]) return null;
    root = list[entry.index];
  }
  return root;
}
```

`probeScopedTarget(target, scope, doc, opts)`: resolve `root = resolveScopeRoot(scope, doc)`; if `root` is null return `{ el: null, reason: 'not_found' }`. Then iterate `target.sel` candidates **filtered to `RELATIVE_KINDS`**, resolving each within `root` (for `text`, run a scoped `textMatches` over `root`; for the others, `queryOneDeep(root, candidate.v)`), applying the same visible/enabled/covered checks as `probeTarget`. Return the same `{ el, reason }` shape (reusing `sawCovered`/`sawDisabled`). If `target.sel` has no relative candidate, return `{ el: null, reason: 'not_found' }`.

`enumerateAnchor(anchorTarget, scope, doc)`:
1. `root = resolveScopeRoot(scope, doc)`; if null, `{ count: 0, container: null }`.
2. Find matches with the shareable candidates in order `text`, `aria`, `name`, `ph`, `role`: if a `text` candidate exists, `matches = scoped textMatches(text, root)` (ignore `i`); else for the first relative candidate of kind in the order, `matches = queryAllDeep(root, candidate.v)`. If no shareable candidate exists, resolve the anchor once via `probeTarget(anchorTarget, root)` (or the scoped probe) and return `{ count: el ? 1 : 0, container: null }`.
3. `count = matches.length`. If `count === 0` → `{ count: 0, container: null }`. If `count === 1` → `{ count: 1, container: null }`.
4. Derive the container for `count >= 2`: `let container = matches[0];` while the count of `matches` that `container.contains(m)` is `> 1`, `container = container.parentElement` (guard against null). Build `let selector = buildCssPath(container);` strip the trailing `:nth-of-type(...)` from the final segment (regex `/:nth-of-type\(\d+\)$/`). While `countMatches(doc, selector) !== count` and `container.parentElement`, walk `container = container.parentElement` and rebuild + re-strip. Return `{ count, container: selector }`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `bun run test:unit -- tests/unit/flows/selectors.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/flows/selectors.js tests/unit/flows/selectors.test.js
git commit -m "feat(flows): scoped resolution and anchor enumeration for loops"
```

---

### Task 3: Player primitives `__umFlowEval` and `__umFlowLoop`

**Files:**
- Modify: `app/content/flowPlayer.js`
- Test: `tests/unit/flows/flowPlayer.test.js`

**Interfaces:**
- Consumes: `probeTarget`, `probeScopedTarget`, `enumerateAnchor` (from `../flows/selectors.js`), `mountBar` (existing).
- Produces (exported from `app/content/flowPlayer.js`, also set on `window` in `installPlayer`):
  - `export async function evaluateCondition(condition, scope = [], waitMs = 10_000) -> boolean`
  - `export async function loopInfo(anchorTarget, scope = [], waitMs = 10_000) -> {count:number, container:string|null}`
  - `playStep(step, opts)` now accepts `opts.scope` and resolves via `probeScopedTarget` when `opts.scope?.length`.

`installPlayer()` additionally sets:
```js
window.__umFlowEval = (condition, scope, waitMs) => evaluateCondition(condition, scope, waitMs);
window.__umFlowLoop = (anchorTarget, scope, waitMs) => loopInfo(anchorTarget, scope, waitMs);
```

- [ ] **Step 1: Write the failing tests** in `tests/unit/flows/flowPlayer.test.js` (add `describe('evaluateCondition and loopInfo')`, importing the two new exports):

```js
import { playStep, installPlayer, evaluateCondition, loopInfo } from '../../../app/content/flowPlayer.js';

describe('evaluateCondition and loopInfo', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('evaluates exists and absent', async () => {
    document.body.innerHTML = '<button id="go">Go</button>';
    stubRect(byId('go'));
    const t = { sel: [{ k: 'id', v: '#go' }], tag: 'button' };
    expect(await evaluateCondition({ kind: 'exists', target: t }, [], 0)).toBe(true);
    expect(await evaluateCondition({ kind: 'absent', target: { sel: [{ k: 'id', v: '#gone' }], tag: 'button' } }, [], 0)).toBe(true);
  });

  it('compares text with the operators', async () => {
    document.body.innerHTML = '<span id="s">Balance is OK</span>';
    const el = byId('s'); stubRect(el);
    const t = { sel: [{ k: 'id', v: '#s' }], tag: 'span' };
    expect(await evaluateCondition({ kind: 'text', target: t, op: 'contains', value: 'ok' }, [], 0)).toBe(true);
    expect(await evaluateCondition({ kind: 'text', target: t, op: 'equals', value: 'nope' }, [], 0)).toBe(false);
  });

  it('reads value as checked state for checkboxes', async () => {
    document.body.innerHTML = '<input id="box" type="checkbox" checked />';
    const el = byId('box'); stubRect(el);
    const t = { sel: [{ k: 'id', v: '#box' }], tag: 'input' };
    expect(await evaluateCondition({ kind: 'value', target: t, op: 'equals', value: 'true' }, [], 0)).toBe(true);
    expect(await evaluateCondition({ kind: 'checked', target: t, checked: true }, [], 0)).toBe(true);
    expect(await evaluateCondition({ kind: 'checked', target: t, checked: false }, [], 0)).toBe(false);
  });

  it('returns false when a comparison target never appears', async () => {
    const t = { sel: [{ k: 'id', v: '#gone' }], tag: 'button' };
    expect(await evaluateCondition({ kind: 'text', target: t, op: 'equals', value: 'x' }, [], 30)).toBe(false);
  });

  it('loops over a repeating anchor', async () => {
    document.body.innerHTML =
      '<ul id="list"><li><button>Apply</button></li><li><button>Apply</button></li></ul>';
    for (const b of document.querySelectorAll('button')) stubRect(b);
    const anchor = { sel: [{ k: 'text', v: 'Apply', i: 0 }], tag: 'button' };
    expect(await loopInfo(anchor, [], 0)).toEqual({ count: 2, container: '#list > li' });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `bun run test:unit -- tests/unit/flows/flowPlayer.test.js`
Expected: FAIL. `evaluateCondition` and `loopInfo` are not exported.

- [ ] **Step 3: Implement in `app/content/flowPlayer.js`**

Add a small private `waitForResolved(target, scope, waitMs)` that polls (reusing the existing `waitForTarget` polling shape but with `probeScopedTarget` when `scope?.length`, else `probeTarget`). `evaluateCondition`:

- `exists`/`text`/`value`/`checked`: `await` the resolved element up to `waitMs`; if none, return `false`. Then:
  - `exists` → `true`.
  - `text` → compare `visibleText(el)` via a case-insensitive, whitespace-collapsed `equals`/`contains`/`not_equals`/`not_contains`.
  - `value` → `actual = (el.type is 'checkbox'/'radio') ? String(el.checked) : String(el.value ?? '')`, then compare.
  - `checked` → `el.checked === condition.checked`.
- `absent`: single-shot `probeScopedTarget`/`probeTarget` with `waitMs` 0; return `!el`.

`loopInfo`: poll `enumerateAnchor(anchorTarget, scope, document)` up to `waitMs` until `count > 0` (or deadline), then return the last result (count 0 on timeout). `waitForTarget` already has the poll; add a parallel `waitForLoop` or generalize.

Modify `playStep` so its `waitForTarget(step.target, ...)` call passes `opts.scope` through, and the wait helper chooses `probeScopedTarget` when a scope is present. Add `window.__umFlowEval`/`window.__umFlowLoop` in `installPlayer`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `bun run test:unit -- tests/unit/flows/flowPlayer.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/content/flowPlayer.js tests/unit/flows/flowPlayer.test.js
git commit -m "feat(flows): player condition and loop primitives"
```

---

### Task 4: Stack-based runner execution with scope

**Files:**
- Modify: `app/flows/runner.js`
- Test: `tests/unit/flows/runner.test.js`

**Interfaces:**
- Consumes: `playStepInTab`, `waitForLoad`, `stopRunInternal`, `finishOk`, `sleep`, `setActiveRun`, `getFlowMeta` (existing in `runner.js`); `flattenSteps` (Task 1).
- Produces: two private helpers and a refactored `executeRun`:
  - `async function evalInTab(tabId, condition, scope, waitMs) -> boolean`
  - `async function loopInTab(tabId, anchorTarget, scope, waitMs) -> {count, container}`
  - `executeRun(payload, run)` walks the tree with an explicit stack and reports a flat pre-order leaf index.

Both helpers inject the player (like `playStepInTab`) and then `chrome.scripting.executeScript` with `func: (a, s, w) => window.__umFlowEval(a, s, w)` / `window.__umFlowLoop(a, s, w)`.

- [ ] **Step 1: Write the failing tests** in `tests/unit/flows/runner.test.js`. Extend `installChromeMock`'s `scripting.executeScript` to dispatch on the `func` it receives, so `if`/`each` runs are observable:

```js
function installChromeMock() {
  const tabs = {
    create: vi.fn(async ({ url }) => ({ id: 42, url })),
    get: vi.fn(async () => ({ id: 42, status: 'complete' })),
    update: vi.fn(async () => ({})),
    remove: vi.fn(async () => {}),
    sendMessage: vi.fn(async () => {}),
    onUpdated: { addListener: vi.fn(), removeListener: vi.fn() },
  };
  const executeScript = vi.fn(async ({ func, args }) => {
    if (typeof func === 'function') return [{ result: func(...args) }];
    return [{ result: { ok: true } }];
  });
  globalThis.chrome = {
    notifications: { create: vi.fn(async () => {}) },
    runtime: { getPlatformInfo: vi.fn(async () => ({})) },
    tabs,
    scripting: { executeScript },
  };
  return { tabs, executeScript };
}

// Test: an `if` chooses the true branch and runs its leaf
it('runs the then branch of an if when the condition holds', async () => {
  const { tabs } = installChromeMock();
  storage.getFlow.mockResolvedValue({
    payload: {
      startUrl: 'https://example.com',
      steps: [
        gotoStep('https://example.com'),
        {
          id: 's_if', type: 'if', origin: '', label: 'If',
          condition: { kind: 'exists', target: { sel: [{ k: 'id', v: '#go' }], tag: 'button' } },
          then: [{ id: 's_click', type: 'click', origin: 'https://example.com', target: { sel: [{ k: 'id', v: '#go' }] } }],
          else: [],
        },
      ],
    },
  });
  // __umFlowEval returns true; __umFlowPlay resolves the click.
  globalThis.chrome.scripting.executeScript.mockImplementation(async ({ func, args }) => {
    if (func?.name === '__umFlowEval') return [{ result: true }];
    return [{ result: { ok: true } }];
  });
  await startFlowRun({ flowId: 'f_1', source: 'manual' });
  await waitFor(() => getFlowRunState() === null);
  expect(tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'um_flow_done', ok: true });
});
```

Because the runner sends anonymous arrow functions (`func: (a,s,w) => window.__umFlowEval(a,s,w)`), name the funcs or use distinct marker args. Give the two runner helpers named functions (`evalInTab` sends `func: evalInTabRunner` where `evalInTabRunner = (c,s,w) => window.__umFlowEval(c,s,w)`) so the test can match on `func.name`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `bun run test:unit -- tests/unit/flows/runner.test.js`
Expected: FAIL. The `if` step hits the `else` branch of `executeRun` (leaf path) and calls `playStepInTab` with a step that has no `target`, then likely misbehaves or the assert on `um_flow_done` fails.

- [ ] **Step 3: Implement the stack walk in `app/flows/runner.js`**

Replace the `for` loop in `executeRun` with an explicit stack. The algorithm:

```js
const total = flattenSteps(payload.steps).filter((s) => s.type !== 'if' && s.type !== 'each').length;
const waitMs = (await getFlowMeta(run.flowId))?.flags?.waitMs ?? 10_000;
let leafIndex = 0;
const stack = [{ steps: payload.steps, cursor: 0, scope: [] }];

while (stack.length > 0) {
  if (!active || active !== run) return;
  if (run.stop || now() - run.startedAt > MAX_RUN_MS) {
    await stopRunInternal(run.stop ? 'stopped' : 'timeout', run.index || leafIndex);
    return;
  }
  const frame = stack[stack.length - 1];
  if (frame.cursor >= frame.steps.length) { stack.pop(); continue; }
  const step = frame.steps[frame.cursor];
  frame.cursor += 1;

  if (step.type === 'if') {
    const cond = await evalInTab(run.tabId, step.condition, frame.scope, waitMs);
    stack.push({ steps: cond ? step.then : step.else, cursor: 0, scope: frame.scope });
    continue;
  }
  if (step.type === 'each') {
    const info = await loopInTab(run.tabId, step.target, frame.scope, waitMs);
    if (info.count > 0) {
      for (let i = info.count - 1; i >= 0; i -= 1) {
        const childScope = info.container
          ? [...frame.scope, { selector: info.container, index: i }]
          : frame.scope;
        stack.push({ steps: step.body, cursor: 0, scope: childScope });
      }
    }
    continue;
  }

  // leaf
  leafIndex += 1;
  run.index = leafIndex;
  await setActiveRun({ runId: run.runId, flowId: run.flowId, tabId: run.tabId, i: leafIndex, startedAt: run.startedAt, waiting: false });
  let result;
  if (step.type === 'goto') { /* unchanged goto block */ }
  else if (step.type === 'handoff') { /* unchanged handoff block, using leafIndex for the messages */ }
  else {
    result = await playStepInTab(run.tabId, step, { waitMs, name: run.name, index: leafIndex, total, scope: frame.scope });
  }
  if (!result?.ok) { await stopRunInternal(result?.reason ?? 'not_found', leafIndex); return; }
  if (step.nav) { /* unchanged waitForLoad */ } else { await sleep(SETTLE_MS); }
}
if (active === run) await finishOk(run);
```

Add `scope` to the `opts` in the existing `playStepInTab` call (the `opts` object is passed straight to `window.__umFlowPlay`, so `playStep` picks up `opts.scope`). Keep the existing `goto`/`handoff` bodies; the only change to them is `i + 1` → `leafIndex` in the progress/message arguments. `total` is passed as before but now the flattened leaf count.

`evalInTab`/`loopInTab` mirror `playStepInTab`'s inject-then-execute shape.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `bun run test:unit -- tests/unit/flows/runner.test.js`
Expected: PASS (existing three tests + the new `if` branch test).

- [ ] **Step 5: Commit**

```bash
git add app/flows/runner.js tests/unit/flows/runner.test.js
git commit -m "feat(flows): stack-based runner execution with scope"
```

---

### Task 5: Labels and the tree editor

**Files:**
- Modify: `app/components/settings/flows/stepLabels.js`
- Modify: `app/components/settings/flows/FlowEditor.jsx`
- Modify: `app/styles/_flows.scss` (add block container styles)
- Test: `tests/playwright/specs/flows-ui.spec.js`

**Interfaces:**
- Consumes: `flattenSteps` (Task 1), `STEP_ICONS`/`stepLabel`/`stepDetail` (stepLabels), the shared UI primitives already imported in `FlowEditor.jsx`.
- Produces: updated `STEP_ICONS` (add `if: QuestionCircleFill`, `each: ArrowRepeat`), `STEP_TYPE_LABELS` (add `if: 'If'`, `each: 'For each'`), `stepLabel`/`stepDetail` branches for `if`/`each`. `FlowEditor` renders a nested tree with Wrap/Unwrap actions and condition/anchor forms.

- [ ] **Step 1: Write the failing unit tests** in a new file `tests/unit/flows/stepLabels.test.js`. The pure label functions are deterministic (no chrome, no vault), unlike the editor JSX which the web harness cannot reach (no `chrome.storage`/decryption there). Add:

```js
import { describe, it, expect } from 'vitest';
import { STEP_ICONS, STEP_TYPE_LABELS, stepLabel, stepDetail } from '../../../app/components/settings/flows/stepLabels.js';

const target = { sel: [{ k: 'text', v: 'Apply now', i: 0 }], tag: 'button', name: 'Apply now' };

describe('if/each labels', () => {
  it('exposes icons and nouns for if and each', () => {
    expect(STEP_ICONS.if).toBeTypeOf('function');
    expect(STEP_ICONS.each).toBeTypeOf('function');
    expect(STEP_TYPE_LABELS.if).toBe('If');
    expect(STEP_TYPE_LABELS.each).toBe('For each');
  });

  it('labels an if by its condition', () => {
    const step = { type: 'if', condition: { kind: 'exists', target } };
    expect(stepLabel(step)).toBe('If: "Apply now" is present');
    expect(stepLabel({ ...step, condition: { kind: 'text', target, op: 'contains', value: 'ok' } })).toBe('If: "Apply now" text contains "ok"');
  });

  it('labels an each by its anchor', () => {
    expect(stepLabel({ type: 'each', target })).toBe('For each: "Apply now"');
  });

  it('details a checked condition', () => {
    const step = { type: 'if', condition: { kind: 'checked', target, checked: false } };
    expect(stepDetail(step)).toBe('not checked');
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `bun run test:unit -- tests/unit/flows/stepLabels.test.js`
Expected: FAIL. `STEP_ICONS.if` and `STEP_ICONS.each` are `undefined`, and `stepLabel` falls through to the `default` branch so the label assertions fail.

- [ ] **Step 2b: Add a light Playwright smoke test** in `tests/playwright/specs/flows-ui.spec.js` that only asserts the Flows empty state is unchanged (the editor tree is unit-covered; the harness cannot decrypt a seeded flow). Skip if the existing empty-state test already covers it; otherwise assert "No flows yet" still renders after the changes.

- [ ] **Step 3: Implement `stepLabels.js` additions**

Add `if: QuestionCircleFill` and `each: ArrowRepeat` to `STEP_ICONS` (import both from `app/icons`), `if: 'If'` and `each: 'For each'` to `STEP_TYPE_LABELS`. Add to `stepLabel(step)`:

- `if`: `step.label` if set, else `If: <condition summary>` where the summary is `"${targetName}" is ${kind}` (e.g. `"Apply now" is present`), building the target name from `step.condition.target.name ?? step.condition.target.text ?? 'the element'`.
- `each`: `step.label` if set, else `For each: "${targetName}"`.

Add to `stepDetail(step)`: `if` returns the condition summary (`present` / `absent` / `text ${op} "value"` / `value ${op} "value"` / `checked` / `not checked`); `each` returns the anchor target name and host.

- [ ] **Step 4: Implement the tree editor in `FlowEditor.jsx`**

Replace the flat `SortableList` with a recursive `StepList` renderer (a local component in the same file) that renders each step as today, and for `if`/`each` renders the block container (IconTile + label + an inner indented `StepList` for `then`/`else`/`body`, plus a Remove that removes the whole block). Add these actions and forms:

- **Wrap in If**: a small toolbar action on a multi-select. Selecting steps and clicking "Wrap in If" moves the selected contiguous steps into a new `if` step's `then` with `condition: { kind: 'exists', target: <copy of the first selected step's target> }`. If the first selected step has no target, the wrap is disabled with a hint.
- **Wrap in For each**: same, into `each` with `target: <copy of the first selected step's target>`.
- **Unwrap**: on a block, restores its children to the parent list in place of the block.
- **Condition form** (inside an `if`'s open params): element picker (a `Select` of the recorded leaf steps by `stepLabel`), kind picker (`present`/`absent`/`text`/`value`/`checked`), operator picker and value `Input` for `text`/`value`, and a checked/unchecked `Select` for `checked`.
- **Anchor picker** (inside an `each`'s open params): a `Select` of recorded leaf steps by `stepLabel`.

When wrapping, show the warning from Review Focus lines 1-2 as a small inline hint when the anchor/body has no shareable candidate (no `text`/`role`/`aria`/`name`/`ph` candidate in its `sel`). Update the step-count display and the "Test run"/"Save" disabled checks to use `flattenSteps(steps).length` instead of `steps.length`.

Add `.fl-step--block` (indent, left border) and `.fl-step__children` (nested list padding) styles to `app/styles/_flows.scss` using existing `--w-*` tokens.

- [ ] **Step 5: Run the full test and build**

Run: `bun run test:unit && bun run test -- flows-ui && bun run build`
Expected: all unit tests pass, the flows-ui spec passes, and the production build succeeds with no new console errors.

- [ ] **Step 6: Commit**

```bash
git add app/components/settings/flows/stepLabels.js app/components/settings/flows/FlowEditor.jsx app/styles/_flows.scss tests/unit/flows/stepLabels.test.js tests/playwright/specs/flows-ui.spec.js
git commit -m "feat(flows): if/each tree editor with wrap, unwrap and condition forms"
```

---

## Verification (controller)

- `bun run test:unit` (full suite; expect the new schema/selectors/flowPlayer/runner/flowsStorage tests green)
- `bun run test -- flows-ui`
- `bun run build`
- `bun run build:firefox` (no manifest/SW change expected, but run to confirm)
- Manual: light + dark mode, keyboard focus on the new tree controls, `prefers-reduced-motion` on the block containers.

## Out of scope

- Recorder changes; break/continue/while; multi-condition (AND/OR) logic.
- Free drag across block boundaries (move via Wrap/Unwrap only).
- `duplicateFlow` recursively re-id-ing nested steps (existing flat behavior kept).
- Background/unattended changes beyond the existing `allowUnattended` flag.
