/**
 * RunPanel: the Run view of the flow editor.
 *
 * How the flow runs (show the tab, how long to wait), and whether it may run on
 * its own. Run on its own is a switch with a plain checklist behind it: it was
 * tested since the steps last changed, every detail has a value, and nothing
 * needs you at run time. The switch stays off until all three are true, and
 * each unmet line says what to do.
 *
 * Also lists the routines that run this flow and how the last run went.
 *
 * @since 5.4.0
 */
import { CheckCircleFill, ExclamationTriangleFill, PlayFill } from '../../../../icons';
import { Select } from '../../../ui/Select';
import { Toggle } from '../../../ui/Toggle';
import { Button } from '../../../ui/Button';
import { STEP_WAIT_OPTIONS, DEFAULT_STEP_WAIT_MS } from '../../../../flows/schema';
import { RUN_REASON_LABELS } from '../stepLabels';
import { useEditor } from './editorContext';

const TRIGGER_TEXT = {
  manual: 'when you press Run',
  schedule: 'on a schedule',
  profile: 'when a profile turns on',
  location: 'when your city changes',
  battery: 'on battery level',
  app: 'when a site opens',
};

function Check({ ok, title, children, action }) {
  return (
    <li className={`fr-check${ok ? ' fr-check--ok' : ''}`}>
      {ok ? (
        <CheckCircleFill size={13} aria-hidden="true" />
      ) : (
        <ExclamationTriangleFill size={13} aria-hidden="true" />
      )}
      <span className="fr-check__text">
        <span className="fr-check__title">{title}</span>
        {children ? <span className="fr-check__more">{children}</span> : null}
      </span>
      {action}
    </li>
  );
}

export function RunPanel() {
  const ed = useEditor();
  const { flags, readiness, routines, lastRun } = ed;
  const onItsOwn = flags.allowUnattended === true && readiness.canRunOnItsOwn;

  return (
    <div className="fr">
      <section className="fr-card">
        <h3 className="fr-card__title">How it runs</h3>
        <div className="fr-row">
          <div className="fr-row__text">
            <span className="fr-row__label">Show the tab while it runs</span>
            <span className="fr-row__hint">Some sites pause in background tabs.</span>
          </div>
          <Toggle
            checked={flags.visible !== false}
            ariaLabel="Show the tab while it runs"
            onChange={(next) => ed.setFlags((f) => ({ ...f, visible: next }))}
          />
        </div>
        <div className="fr-row">
          <div className="fr-row__text">
            <span className="fr-row__label">Wait up to</span>
            <span className="fr-row__hint">How long each step waits for its element to appear.</span>
          </div>
          <div className="fr-row__control">
            <Select
              ariaLabel="Wait up to"
              options={STEP_WAIT_OPTIONS.map((ms) => ({
                value: ms,
                label: `${ms / 1000} seconds per step`,
              }))}
              value={flags.waitMs ?? DEFAULT_STEP_WAIT_MS}
              onChange={(v) => ed.setFlags((f) => ({ ...f, waitMs: Number(v) }))}
            />
          </div>
        </div>
      </section>

      <section className="fr-card">
        <div className="fr-row">
          <div className="fr-row__text">
            <span className="fr-row__label">Run on its own</span>
            <span className="fr-row__hint">
              Lets a schedule or a website trigger run this without you at the screen.
            </span>
          </div>
          <Toggle
            checked={onItsOwn}
            ariaLabel="Run on its own"
            disabled={!readiness.canRunOnItsOwn}
            onChange={(next) => ed.setFlags((f) => ({ ...f, allowUnattended: next }))}
          />
        </div>
        <ul className="fr-checks" aria-label="Before it can run on its own">
          <Check
            ok={readiness.tested}
            title={readiness.tested ? 'Tested with these steps' : 'Not tested with these steps'}
            action={
              readiness.tested ? null : (
                <Button variant="soft" size="sm" onClick={ed.testRun} disabled={!ed.canTest}>
                  <PlayFill size={11} />
                  Test run
                </Button>
              )
            }
          >
            {readiness.tested
              ? null
              : ed.dirtySteps
                ? 'You changed the steps. Save and test again.'
                : 'Run it once while you watch.'}
          </Check>
          <Check
            ok={readiness.detailsReady}
            title={readiness.detailsReady ? 'Every detail has a value' : 'A detail has no value'}
            action={
              readiness.detailsReady ? null : (
                <Button variant="soft" size="sm" onClick={ed.goToDetails}>
                  Open Details
                </Button>
              )
            }
          >
            {readiness.detailsReady ? null : 'Fill it in, or choose "Ask me every time" and run it yourself.'}
          </Check>
          <Check ok={!readiness.needsYou} title={readiness.needsYou ? 'It needs you' : 'It never needs you'}>
            {readiness.needsYou ? readiness.needsYouWhy : null}
          </Check>
        </ul>
      </section>

      <section className="fr-card">
        <h3 className="fr-card__title">Used by</h3>
        {routines.length === 0 ? (
          <p className="fr-empty">
            No routine runs this flow yet. Add a &ldquo;Run a flow&rdquo; action in Routines, or press Run
            in the Flows list.
          </p>
        ) : (
          <ul className="fr-routines">
            {routines.map((r) => (
              <li key={r.id} className="fr-routine">
                <span className="fr-routine__name">{r.name}</span>
                <span className="fr-routine__meta">
                  {TRIGGER_TEXT[r.trigger] ?? r.trigger}
                  {r.profile ? `, ${r.profile}` : ''}
                  {r.enabled ? '' : ', off'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {lastRun ? (
        <section className="fr-card">
          <h3 className="fr-card__title">Last run</h3>
          <p className={`fr-last${lastRun.ok === false ? ' fr-last--bad' : ''}`}>
            {lastRun.ok === false
              ? `Stopped at step ${Math.max(1, lastRun.failedAt ?? 1)}: ${RUN_REASON_LABELS[lastRun.reason] ?? 'it stopped'}.`
              : 'Finished without a problem.'}
          </p>
        </section>
      ) : null}
    </div>
  );
}
