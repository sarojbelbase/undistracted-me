# Cost Routing: Flash vs Pro

How to pick the model for each dispatched task during the v5 (Profiles + MCP)
build. Goal: spend the expensive model only where it earns its keep.

## Model IDs

| Role | Model ID | Cost | Use for |
|---|---|---|---|
| flash | `deepseek/deepseek-flash` | low | mechanical, fully specified, low-risk tasks |
| pro | `deepseek/deepseek-v4-pro` | high | architectural, novel, security sensitive, cross-cutting |
| flash (free) | `deepseek/deepseek-v4.1-flash-free` | zero | same as flash, but rate limited; prefer when volume is high |

## Routing rule

Route to **flash** unless the task needs **pro**.

Use **flash** when the task is:

- Mechanical and fully specified: bump versions, rename a constant, add a
  `@since` JSDoc tag, run a script and paste the output.
- Pattern-following: write a unit test for an existing function, add a widget
  following `WIDGET-BUILDING.md`, add a row to a docs table, mirror an existing
  pattern in a sibling file.
- Low blast radius: isolated files, no shared stores, no architectural change.
- Verifiable by a checklist the task itself already contains.

Use **pro** when the task is:

- Architectural or novel: the profiles resolver, the sharded sync migration, the
  MCP bridge handshake, anything not already specified line by line in the plan.
- Security sensitive: HMAC handshake, token handling, untrusted wrapping,
  blocking rule ownership, anything an extension-security review would flag.
- Ambiguous or cross-cutting: touches `App.jsx`, `app/bg.js`, the sync engine,
  the build pipeline, or requires a design decision the plan left open.
- High blast radius: many files, shared Zustand stores, schema changes.

Tie-break: when unsure, route to **pro**. A wrong flash answer is rework that
costs more than the pro call it would have saved.

## Loop

1. Read the next task from the todo list (its plan section, files, acceptance
   checks).
2. Classify flash vs pro with the rule above.
3. Dispatch with the subagent tool: `model` = the classified id, `prompt` = the
   task spec plus PLAN.md section 0 guardrails.
4. Verify against the task's acceptance checks before marking done.
5. Update the todo list and repeat.

House rules still apply to every dispatched task (AGENTS.md plus PLAN.md
section 0). Cost optimization never overrides correctness or the no-em-dash,
no-Oxford-comma conventions.
