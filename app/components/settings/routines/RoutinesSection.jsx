/**
 * The routines of the profile in use: the list, or the empty state with templates.
 *
 * A routine is a trigger ("when") plus a list of actions ("then"). The editor
 * works on its own copy and saves on Save; `onChange` then receives the whole
 * new list and the parent stores it.
 *
 * "Run" runs a routine right away. Actions that only show something (web data or
 * a web page) open a small result dialog.
 *
 * @since 4.12.0
 */
import { useState } from 'react';
import { LightningChargeFill, PlusLg } from '../../../icons';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { IconTile } from '../../ui/IconTile';
import { SettingsSection } from '../../ui/SettingsSection';
import { snackbar } from '../../ui/Snackbar';
import { ProfileIcon, colorHex } from '../profileVisuals';
import { useProfilesStore } from '../../../profiles/useProfilesStore';
import { useFlowsStore } from '../../../flows/useFlowsStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { runManualRoutine, runRoutineActions } from '../../../profiles/routinesRuntime';
import { useRoutineLastRun } from '../../../hooks/useRoutineLastRun';
import { ROUTINES_COPY as COPY } from './copy';
import { actionLabel, routineSummary } from './labels';
import { ROUTINE_TEMPLATES } from './templates';
import { RoutineRow } from './RoutineRow';
import { RoutineEditor } from './RoutineEditor';
import { ResultModal } from './ResultModal';

const newId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : String(Date.now());

/** One template: its tile, name and what it will do, in the words of a row. */
function TemplateCard({ routine, profiles, isDark, onOpen }) {
  const flows = useFlowsStore((s) => s.flows);
  const clockFormat = useSettingsStore((s) => s.clockFormat);
  return (
    <Button variant="bare" className="settings-preset" onClick={onOpen}>
      <IconTile tone="solid" color={colorHex(routine.color, isDark)}>
        <ProfileIcon name={routine.icon} size={12} color="var(--w-on-solid)" />
      </IconTile>
      <span className="settings-preset__text">
        <span className="settings-row__label">{routine.name}</span>
        <span className="settings-row__desc">{routineSummary(routine, { flows, profiles, clockFormat })}</span>
      </span>
    </Button>
  );
}

export function RoutinesSection({ routines, onChange, isDark, onOpenFlows }) {
  const profiles = useProfilesStore((s) => s.profiles);
  const lastRun = useRoutineLastRun();

  const [editing, setEditing] = useState(null); // { routine, isNew }; no routine yet starts blank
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
        name: COPY.row.copyName(routine.name),
        trigger: { ...routine.trigger, days: [...(routine.trigger.days ?? [])] },
        actions: routine.actions.map((a) => ({ type: a.type, params: { ...a.params } })),
      },
    ]);
  };

  const run = async (routine, start = runManualRoutine) => {
    try {
      const results = await start(routine);
      const previews = results.filter((r) => r.type === 'fetchJson' || r.type === 'embedUrl');
      if (previews.length > 0) {
        setResult({ name: routine.name, previews });
      } else if (results.some((r) => !r.ok)) {
        const failed = new Set(results.filter((r) => !r.ok).map((r) => actionLabel(r.type)));
        snackbar(COPY.notices.partly([...failed].join(', ')));
      } else {
        snackbar(COPY.notices.ran(routine.name));
      }
    } catch {
      snackbar(COPY.notices.failed(routine.name));
    }
  };

  const create = () => setEditing({ isNew: true });

  return (
    <>
      {list.length === 0 ? (
        <>
          <EmptyState
            size="sm"
            icon={<LightningChargeFill size={18} />}
            title={COPY.empty.title}
            text={COPY.empty.text}
            action={
              <Button variant="soft" size="sm" onClick={create}>
                {COPY.empty.action}
              </Button>
            }
          />
          <SettingsSection title={COPY.templates.title}>
            <div className="auto-cards">
              {ROUTINE_TEMPLATES.map((template) => (
                <TemplateCard
                  key={template.id}
                  routine={template.build()}
                  profiles={profiles}
                  isDark={isDark}
                  onOpen={() =>
                    setEditing({
                      isNew: true,
                      routine: { ...template.build(), id: newId(), enabled: true },
                    })
                  }
                />
              ))}
            </div>
          </SettingsSection>
        </>
      ) : (
        <SettingsSection
          title={COPY.list.title}
          action={
            <Button variant="ghost" size="sm" onClick={create}>
              <PlusLg size={10} />
              {COPY.list.add}
            </Button>
          }
        >
          <div className="settings-rows" role="list">
            {list.map((routine) => (
              <RoutineRow
                key={routine.id}
                routine={routine}
                profiles={profiles}
                isDark={isDark}
                lastRunAt={lastRun[routine.id]}
                onOpen={() => setEditing({ routine, isNew: false })}
                onRun={() => run(routine)}
                onToggle={(next) => setEnabled(routine.id, next)}
                onDuplicate={() => duplicate(routine)}
                onDelete={() => remove(routine.id)}
              />
            ))}
          </div>
        </SettingsSection>
      )}

      {editing && (
        <RoutineEditor
          routine={editing.routine}
          isNew={editing.isNew}
          profiles={profiles}
          isDark={isDark}
          onClose={() => setEditing(null)}
          onSave={upsert}
          onTest={(routine) => run(routine, (r) => runRoutineActions(r, { manual: true }))}
          onOpenFlows={onOpenFlows}
        />
      )}

      {result && <ResultModal result={result} onClose={() => setResult(null)} />}
    </>
  );
}
