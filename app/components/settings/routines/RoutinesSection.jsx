/**
 * Routines settings tab: lists and edits the selected profile's routines, with
 * add/edit/delete/toggle/run/duplicate. Modeled on Samsung Modes-and-Routines:
 * a trigger ("when") plus a list of actions ("then").
 *
 * The editor edits a local draft and commits on Save. The parent's `onChange`
 * receives the new routines array and persists it immediately via
 * `updateProfile(scopeId, { routines })`, so there is no Studio draft to
 * round-trip: the selected profile is updated as soon as the editor saves.
 *
 * The "Run" action executes the routine live via `runManualRoutine` and shows a
 * small result preview for `fetchJson` / `embedUrl` actions (a JSON dump or an
 * iframe), matching the Phase 1 scope: these two actions are display-only, not
 * new widgets.
 *
 * @since 4.12.0
 */

import { useState } from 'react';
import { LightningChargeFill } from '../../../icons';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { IconTile } from '../../ui/IconTile';
import { snackbar } from '../../ui/Snackbar';
import { ProfileIcon } from '../profileVisuals';
import { useProfilesStore } from '../../../profiles/useProfilesStore';
import { useWidgetInstancesStore } from '../../../store/useWidgetInstancesStore';
import { runManualRoutine } from '../../../profiles/routinesRuntime';
import { useRoutineLastRun } from '../../../hooks/useRoutineLastRun';
import { EMPTY_STATES } from '../../../constants/emptyStates';
import { ROUTINE_TEMPLATES } from './templates';
import { RoutineRow } from './RoutineRow';
import { RoutineEditor } from './RoutineEditor';
import { ResultModal } from './ResultModal';

const newId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : String(Date.now());

export function RoutinesSection({ routines, onChange, isDark, onOpenFlows }) {
  const profiles = useProfilesStore((s) => s.profiles);
  const instances = useWidgetInstancesStore((s) => s.instances);
  const lastRun = useRoutineLastRun();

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

  const duplicate = (routine) => {
    onChange([
      ...list,
      {
        ...routine,
        id: newId(),
        trigger: { ...routine.trigger, days: [...(routine.trigger.days ?? [])] },
        actions: routine.actions.map((a) => ({ type: a.type, params: { ...a.params } })),
      },
    ]);
  };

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

  const workProfileId = profiles.find((p) => p.name.toLowerCase().includes('work'))?.id;

  const openTemplate = (template) => {
    setEditing({
      mode: 'edit',
      routine: { ...template.build({ workProfileId }), id: newId(), enabled: true },
    });
  };

  return (
    <div className="rt">
      {list.length === 0 ? (
        <>
          <EmptyState
            icon={<LightningChargeFill size={22} color="var(--w-ink-3)" />}
            title={EMPTY_STATES.routines.list.title}
            text={EMPTY_STATES.routines.list.text}
            action={
              <Button variant="soft" size="sm" onClick={() => setEditing({ mode: 'create' })}>
                New routine
              </Button>
            }
          />
          <div className="rt-templates">
            <span className="rt-templates__label">Start from a template</span>
            {ROUTINE_TEMPLATES.map((template) => {
              const preview = template.build({ workProfileId });
              return (
                <Button variant="bare"
                  key={template.id}
                  type="button"
                  className="rt-template"
                  onClick={() => openTemplate(template)}
                >
                  <IconTile size="sm" tone="accent">
                    <ProfileIcon name={preview.icon} size={11} color="var(--w-accent)" />
                  </IconTile>
                  <span className="rt-template__main">
                    <span className="rt-template__title">{template.title}</span>
                    <span className="rt-template__hint">{template.hint}</span>
                  </span>
                </Button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="rt-list" role="list">
          {list.map((routine) => (
            <RoutineRow
              key={routine.id}
              routine={routine}
              isDark={isDark}
              lastRunAt={lastRun[routine.id]}
              onOpen={() => setEditing({ mode: 'edit', routine })}
              onRun={() => run(routine)}
              onToggle={(next) => setEnabled(routine.id, next)}
              onDuplicate={() => duplicate(routine)}
              onDelete={() => remove(routine.id)}
            />
          ))}
        </div>
      )}

      {list.length > 0 && (
        <div className="rt__new">
          <Button variant="secondary" onClick={() => setEditing({ mode: 'create' })}>
            New routine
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
          onOpenFlows={onOpenFlows}
        />
      )}

      {result && <ResultModal result={result} onClose={() => setResult(null)} />}
    </div>
  );
}
