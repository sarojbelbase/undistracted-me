/**
 * Routines settings tab: lists and edits the active profile's routines, with
 * add/edit/delete/toggle/run. Modeled on Samsung Modes-and-Routines: a trigger
 * ("when") plus a list of actions ("then").
 *
 * The editor edits a local draft and commits on Save. The parent's `onChange`
 * receives the new routines array and persists it immediately via
 * `updateProfile(activeId, { routines })`, so there is no Studio draft to
 * round-trip: the active profile is updated as soon as the editor saves.
 *
 * The "Run" action executes the routine live via `runManualRoutine` and shows a
 * small result preview for `fetchJson` / `embedUrl` actions (a JSON dump or an
 * iframe), matching the Phase 1 scope: these two actions are display-only, not
 * new widgets.
 *
 * @since 4.12.0
 */

import { useState } from 'react';
import { PlayFill, Pencil, Trash, LightningCharge } from 'react-bootstrap-icons';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { Toggle } from '../../ui/Toggle';
import { EmptyState } from '../../ui/EmptyState';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { ProfileIcon, ColorDot } from '../profileVisuals';
import { snackbar } from '../../ui/Snackbar';
import { useProfilesStore } from '../../../profiles/useProfilesStore';
import { useWidgetInstancesStore } from '../../../store/useWidgetInstancesStore';
import { runManualRoutine } from '../../../profiles/routinesRuntime';
import { triggerSummary, actionSummary } from './labels';
import { RoutineEditor } from './RoutineEditor';
import { ResultModal } from './ResultModal';

// ─── Section ──────────────────────────────────────────────────────────────────

export function RoutinesSection({ routines, onChange, isDark }) {
  const profiles = useProfilesStore((s) => s.profiles);
  const instances = useWidgetInstancesStore((s) => s.instances);

  const [editing, setEditing] = useState(null); // { mode: 'create' } | { mode: 'edit', routine }
  const [result, setResult] = useState(null);

  const list = Array.isArray(routines) ? routines : [];

  const upsert = (routine) => {
    const exists = list.some((r) => r.id === routine.id);
    onChange(exists ? list.map((r) => (r.id === routine.id ? routine : r)) : [...list, routine]);
    setEditing(null);
  };

  const remove = (id) => onChange(list.filter((r) => r.id !== id));

  const setEnabled = (id, enabled) =>
    onChange(list.map((r) => (r.id === id ? { ...r, enabled } : r)));

  const run = async (routine) => {
    try {
      const results = await runManualRoutine(routine);
      const previews = results.filter((r) => r.type === 'fetchJson' || r.type === 'embedUrl');
      if (previews.length > 0) {
        setResult({ name: routine.name, previews });
      } else {
        snackbar(`Ran ${routine.name}.`);
      }
    } catch {
      snackbar(`Could not run ${routine.name}.`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {list.length === 0 ? (
        <EmptyState
          icon={<LightningCharge size={22} color="var(--w-ink-3)" />}
          title="No routines"
          text="Automate this profile with an if-this-then-that rule."
          action={<Button onClick={() => setEditing({ mode: 'create' })}>New Routine</Button>}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map((routine) => (
            <div
              key={routine.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                background: 'var(--panel-bg)',
                border: '1px solid var(--card-border)',
                borderRadius: 10,
              }}
            >
              <ColorDot color={routine.color} isDark={isDark} />
              <ProfileIcon name={routine.icon} size={14} />
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--w-ink-1)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {routine.name}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: 'var(--w-ink-4)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {triggerSummary(routine.trigger)}
                  {routine.actions.length > 0 &&
                    ` · ${routine.actions.map(actionSummary).join(', ')}`}
                </span>
              </div>
              <IconButton label={`Run ${routine.name}`} size="sm" onClick={() => run(routine)}>
                <PlayFill size={13} />
              </IconButton>
              <IconButton
                label={`Edit ${routine.name}`}
                size="sm"
                onClick={() => setEditing({ mode: 'edit', routine })}
              >
                <Pencil size={13} />
              </IconButton>
              <ConfirmButton danger label="Delete routine" onConfirm={() => remove(routine.id)}>
                <Trash size={13} />
              </ConfirmButton>
              <Toggle
                checked={routine.enabled}
                ariaLabel={`Enable ${routine.name}`}
                onChange={(next) => setEnabled(routine.id, next)}
              />
            </div>
          ))}
        </div>
      )}

      {list.length > 0 && (
        <div style={{ marginTop: 4 }}>
          <Button variant="secondary" onClick={() => setEditing({ mode: 'create' })}>
            New Routine
          </Button>
        </div>
      )}

      {editing && (
        <RoutineEditor
          routine={editing.mode === 'edit' ? editing.routine : null}
          profiles={profiles}
          instances={instances}
          isDark={isDark}
          onClose={() => setEditing(null)}
          onSave={upsert}
        />
      )}

      {result && <ResultModal result={result} onClose={() => setResult(null)} />}
    </div>
  );
}
