/**
 * ActionList: the "Then" half of the routine editor.
 *
 * The actions run from top to bottom, so they sit in the shared SortableList:
 * drag the handle or use the keyboard to reorder. Clicking one opens its fields
 * in place, one at a time.
 *
 * "Add action" opens a small form under the list: pick a tile, fill in its
 * fields, add it. While there is nothing in the list the form is simply there.
 * What is in it belongs to the parent as `pending`, so Save also takes along an
 * action that was filled in but not added yet.
 *
 * Every action carries a local `key`, so an open one stays open while it moves.
 * The editor strips the keys on Save.
 *
 * @since 5.1.0
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PlusLg, XLg } from '../../../icons';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { SettingsSection } from '../../ui/SettingsSection';
import { SortableList } from '../../ui/SortableList';
import { runsWithoutNewTab } from '../../../profiles/routines';
import { useProfilesStore } from '../../../profiles/useProfilesStore';
import { useFlowsStore } from '../../../flows/useFlowsStore';
import { ActionParams, defaultActionParams } from './ActionParams';
import { ROUTINES_COPY } from './copy';
import { FieldNote } from './FieldNote';
import { ItemToggle } from './ItemToggle';
import { ACTION_OPTIONS, actionDetail, actionIcon, actionLabel, joinWords } from './labels';
import { TilePicker } from './TilePicker';

const COPY = ROUTINES_COPY.then;

const withParam = (action, key, value) => ({ ...action, params: { ...action.params, [key]: value } });

export function ActionList({
  actions,
  pending,
  trigger,
  profiles,
  onChange,
  onPendingChange,
  onAdd,
  onOpenFlows,
}) {
  const flows = useFlowsStore((s) => s.flows);
  const activeId = useProfilesStore((s) => s.activeId);
  const others = profiles.filter((p) => p.id !== activeId);
  // Nowhere to switch to, or a routine that runs on arriving: do not offer it.
  const canSwitch = others.length > 0 && trigger.type !== 'profile';
  const options = canSwitch ? ACTION_OPTIONS : ACTION_OPTIONS.filter((o) => o.value !== 'activateProfile');
  const [openKey, setOpenKey] = useState(null);
  const [adding, setAdding] = useState(false);
  const addRef = useRef(null);
  const formRef = useRef(null);

  const empty = actions.length === 0;
  const showForm = adding || empty;

  // Focus follows the form: into its tiles when it opens, back to "Add action"
  // when it closes. On the first paint the editor focuses the name instead. Before
  // paint, so a key pressed right away never lands on the wrong control.
  const shown = useRef(showForm);
  useLayoutEffect(() => {
    if (shown.current === showForm) return;
    shown.current = showForm;
    if (showForm) formRef.current?.querySelector('[role="radio"][tabindex="0"]')?.focus();
    else addRef.current?.focus();
  }, [showForm]);

  // The form grows at the end of a scrolling dialog: keep all of it in view.
  const picked = pending?.type;
  useEffect(() => {
    if (adding || picked) formRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [adding, picked]);

  const closeForm = () => {
    onPendingChange(null);
    setAdding(false);
    if (empty) formRef.current?.querySelector('[role="radio"][tabindex="0"]')?.focus();
  };

  const add = () => {
    onAdd(pending);
    onPendingChange(null);
    setAdding(false);
  };

  const remove = (key) => {
    onChange(actions.filter((a) => a.key !== key));
    addRef.current?.focus();
  };

  const byKey = (key) => actions.find((a) => a.key === key);
  const labelFor = (key) => actionLabel(byKey(key)?.type);

  const fields = (action, onParamChange) => (
    <ActionParams
      action={action}
      profiles={others}
      trigger={trigger}
      onParamChange={onParamChange}
      onRecordOne={onOpenFlows}
    />
  );

  const renderAction = (key, { handle }) => {
    const action = byKey(key);
    if (!action) return null;
    const label = actionLabel(action.type);
    const open = openKey === key;
    return (
      <>
        <div className="um-sort__item-row">
          {actions.length > 1 ? handle : null}
          <ItemToggle
            icon={actionIcon(action.type)}
            name={label}
            detail={actionDetail(action, flows, profiles)}
            open={open}
            onToggle={() => setOpenKey(open ? null : key)}
          />
          <IconButton size="sm" className="um-icon-btn--danger" label={COPY.remove(label)} onClick={() => remove(key)}>
            <XLg size={11} />
          </IconButton>
        </div>
        {open ? (
          <div className="auto-item__fields">
            {fields(action, (name, value) =>
              onChange(actions.map((a) => (a.key === key ? withParam(a, name, value) : a))),
            )}
          </div>
        ) : null}
      </>
    );
  };

  // On a schedule or a website, some actions still wait for an open new tab.
  // The other triggers say so once, next to the trigger itself.
  const waiting = [
    ...new Set(actions.filter((a) => !runsWithoutNewTab(trigger, a)).map((a) => `"${actionLabel(a.type)}"`)),
  ];
  const oneByOne = trigger.type === 'schedule' || trigger.type === 'app';

  return (
    <SettingsSection
      title={COPY.title}
      action={
        empty ? null : (
          <Button
            ref={addRef}
            variant="ghost"
            size="sm"
            aria-expanded={showForm}
            onClick={() => (showForm ? closeForm() : setAdding(true))}
          >
            <PlusLg size={10} />
            {COPY.add}
          </Button>
        )
      }
    >
      {empty ? null : (
        <SortableList
          ids={actions.map((a) => a.key)}
          onReorder={(keys) => onChange(keys.map(byKey))}
          labelFor={labelFor}
          renderItem={renderAction}
        />
      )}

      {trigger.type === 'profile' && actions.some((a) => a.type === 'activateProfile') ? (
        <FieldNote tone="warn">{COPY.noSwitchHere}</FieldNote>
      ) : null}

      {oneByOne && waiting.length > 0 ? (
        <FieldNote>{COPY.someNeedTab(joinWords(waiting), waiting.length)}</FieldNote>
      ) : null}

      {showForm ? (
        <div
          ref={formRef}
          role="group"
          aria-label={COPY.add}
          className={empty && !pending ? undefined : 'settings-inline-form'}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || (empty && !pending)) return;
            e.stopPropagation(); // Escape leaves this form, not the whole editor
            closeForm();
          }}
        >
          <TilePicker
            ariaLabel={COPY.aria}
            options={options}
            value={pending?.type ?? null}
            onChange={(type) => onPendingChange({ type, params: defaultActionParams(type, others) })}
          />
          {pending ? fields(pending, (name, value) => onPendingChange(withParam(pending, name, value))) : null}
          {empty && !pending ? null : (
            <div className="auto-actions">
              {empty ? null : (
                <Button variant="ghost" size="sm" onClick={closeForm}>
                  {COPY.cancel}
                </Button>
              )}
              <Button variant="soft" size="sm" disabled={!pending} onClick={add}>
                {COPY.confirm}
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </SettingsSection>
  );
}
