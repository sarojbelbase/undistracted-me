/**
 * RunPanel: the Run view of the flow editor.
 *
 * How the flow runs (show the tab, how long to wait) and whether it may run on
 * its own. That switch has a plain checklist under it: it was tested since the
 * steps last changed, every detail has a value and nothing needs you while it
 * runs. It stays off until all three are true, and each open one says what to
 * do. Then the routines that run this flow and how the last run went.
 *
 * @since 5.4.0
 */
import { CheckCircleFill, ExclamationTriangleFill } from '../../../../icons';
import { Button } from '../../../ui/Button';
import { Select } from '../../../ui/Select';
import { SettingsRow } from '../../../ui/SettingsRow';
import { SettingsSection } from '../../../ui/SettingsSection';
import { Toggle } from '../../../ui/Toggle';
import { DEFAULT_STEP_WAIT_MS, STEP_WAIT_OPTIONS } from '../../../../flows/schema';
import { FieldNote } from '../../routines/FieldNote';
import { FLOWS_COPY } from '../copy';
import { runReason } from '../stepLabels';
import { useEditor } from './editorContext';

const COPY = FLOWS_COPY.run;

const WAITS = STEP_WAIT_OPTIONS.map((ms) => ({ value: ms, label: COPY.waitMs.seconds(ms / 1000) }));

function Check({ ok, title, hint, action }) {
  const Icon = ok ? CheckCircleFill : ExclamationTriangleFill;
  return (
    <li className="fe-check" data-ok={ok}>
      <Icon size={13} aria-hidden="true" />
      <span className="settings-preset__text">
        <span className="w-row-title">{title}</span>
        {ok ? null : <span className="w-row-meta">{hint}</span>}
      </span>
      {ok ? null : action}
    </li>
  );
}

function Checks() {
  const ed = useEditor();
  const { tested, detailsReady, needsYou, needsYouWhy } = ed.readiness;
  const { checks } = COPY;
  return (
    <ul className="settings-inline-form fe-checks" aria-label={checks.aria}>
      <Check
        ok={tested}
        title={tested ? checks.tested : checks.untested}
        hint={ed.dirtySteps ? checks.changedHint : checks.untestedHint}
        action={
          <Button variant="soft" size="sm" onClick={ed.testRun} disabled={!ed.canTest}>
            {FLOWS_COPY.editor.test}
          </Button>
        }
      />
      <Check
        ok={detailsReady}
        title={detailsReady ? checks.filled : checks.unfilled}
        hint={checks.unfilledHint}
        action={
          <Button variant="soft" size="sm" onClick={ed.goToDetails}>
            {checks.openDetails}
          </Button>
        }
      />
      <Check ok={!needsYou} title={needsYou ? checks.needsYou : checks.free} hint={needsYouWhy} />
    </ul>
  );
}

export function RunPanel() {
  const ed = useEditor();
  const { flags, readiness, routines, lastRun } = ed;
  const { triggers, where } = COPY.usedBy;

  return (
    <div className="settings-stack">
      <SettingsSection title={COPY.title}>
        <div className="settings-rows">
          <SettingsRow label={COPY.visible.label} description={COPY.visible.hint}>
            <Toggle
              checked={flags.visible !== false}
              ariaLabel={COPY.visible.label}
              onChange={(next) => ed.setFlags((f) => ({ ...f, visible: next }))}
            />
          </SettingsRow>
          <SettingsRow label={COPY.waitMs.label} description={COPY.waitMs.hint}>
            <Select
              ariaLabel={COPY.waitMs.label}
              options={WAITS}
              value={flags.waitMs ?? DEFAULT_STEP_WAIT_MS}
              onChange={(waitMs) => ed.setFlags((f) => ({ ...f, waitMs }))}
            />
          </SettingsRow>
          <SettingsRow label={COPY.allowUnattended.label} description={COPY.allowUnattended.hint}>
            <Toggle
              checked={flags.allowUnattended === true && readiness.canRunOnItsOwn}
              ariaLabel={COPY.allowUnattended.label}
              disabled={!readiness.canRunOnItsOwn}
              onChange={(next) => ed.setFlags((f) => ({ ...f, allowUnattended: next }))}
            />
          </SettingsRow>
        </div>
        <Checks />
      </SettingsSection>

      <SettingsSection
        title={COPY.usedBy.title}
        action={
          ed.openRoutines ? (
            <Button variant="ghost" size="sm" onClick={ed.openRoutines}>
              {COPY.usedBy.open}
            </Button>
          ) : null
        }
      >
        {routines.length === 0 ? (
          <p className="settings-intro">{COPY.usedBy.none}</p>
        ) : (
          <div className="settings-rows" role="list">
            {routines.map((r) => (
              <SettingsRow
                key={r.id}
                role="listitem"
                label={r.name}
                description={where(triggers[r.trigger] ?? r.trigger, r.profile)}
              >
                {r.enabled ? null : <span className="w-caption">{COPY.usedBy.off}</span>}
              </SettingsRow>
            ))}
          </div>
        )}
      </SettingsSection>

      {lastRun ? (
        <SettingsSection title={COPY.last.title}>
          {lastRun.ok === false ? (
            <FieldNote tone="error" role={null}>
              {COPY.last.failed(Math.max(1, lastRun.failedAt ?? 1), runReason(lastRun.reason))}
            </FieldNote>
          ) : (
            <FieldNote tone="ok" role={null}>
              {COPY.last.ok}
            </FieldNote>
          )}
        </SettingsSection>
      ) : null}
    </div>
  );
}
