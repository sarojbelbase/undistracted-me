/**
 * ActionStep: the "Then" step of the routine editor. It shows one of three
 * things, so it never grows past the dialog:
 *
 *   'list'   the actions, top to bottom as they run: reorder, open or remove one
 *   'pick'   the kinds of action as tiles
 *   a key    the fields of that action
 *
 * Picking a tile puts the action in the list right away and opens its fields.
 * There is nothing to confirm, so nothing that was filled in can be forgotten.
 * The parent holds the page, so it is still there after a look at another step.
 *
 * Every action carries a local `key`. The editor strips it on Save.
 *
 * @since 5.1.0
 */
import { useLayoutEffect, useRef } from 'react';
import { ArrowLeft, PlusLg, Trash3Fill } from '../../../icons';
import { Button } from '../../ui/Button';
import { FieldNote } from '../../ui/FieldNote';
import { IconButton } from '../../ui/IconButton';
import { IconTile } from '../../ui/IconTile';
import { SortableList } from '../../ui/SortableList';
import { TilePicker } from '../../ui/TilePicker';
import { runsWithoutNewTab } from '../../../profiles/routines';
import { useProfilesStore } from '../../../profiles/useProfilesStore';
import { useFlowsStore } from '../../../flows/useFlowsStore';
import { ActionParams, defaultActionParams } from './ActionParams';
import { ROUTINES_COPY } from './copy';
import { ItemToggle } from './ItemToggle';
import { ACTION_OPTIONS, actionDetail, actionIcon, actionLabel, joinWords } from './labels';

const COPY = ROUTINES_COPY.then;

let keys = 0;
export const withKey = (action) => ({
  key: `action-${(keys += 1)}`,
  type: action.type,
  params: { ...action.params },
});

/** Where the step opens: on what is still missing, else on the list. */
export const firstPage = (actions, isReady) =>
  actions.length === 0 ? 'pick' : actions.find((a) => !isReady(a))?.key ?? 'list';

const FIELD = 'input, textarea, [role="combobox"], [aria-haspopup="listbox"], .auto-page__fields button';

export function ActionStep({ actions, page, onPage, trigger, profiles, onChange, onOpenFlows }) {
  const flows = useFlowsStore((s) => s.flows);
  const activeId = useProfilesStore((s) => s.activeId);
  const others = profiles.filter((p) => p.id !== activeId);
  // Nowhere to switch to or a routine that runs on arriving: do not offer it.
  const canSwitch = others.length > 0 && trigger.type !== 'profile';
  const options = canSwitch ? ACTION_OPTIONS : ACTION_OPTIONS.filter((o) => o.value !== 'activateProfile');
  const root = useRef(null);

  const byKey = (key) => actions.find((a) => a.key === key);
  const open = byKey(page);
  const showing = actions.length === 0 ? 'pick' : open ? page : page === 'pick' ? 'pick' : 'list';

  // Focus follows the page: to its first field, to the tiles or back to the row
  // it came from. Before paint, so a key pressed right away lands where it looks.
  const shown = useRef(showing);
  useLayoutEffect(() => {
    const from = shown.current;
    if (from === showing) return;
    shown.current = showing;
    const find = (selector) => root.current?.querySelector(selector);
    if (showing === 'pick') find('[role="radio"][tabindex="0"]')?.focus();
    else if (showing === 'list') (find(`[data-action="${from}"]`) ?? find('[data-add]'))?.focus();
    else (find(FIELD) ?? find('button'))?.focus();
  }, [showing]);

  const pick = (type) => {
    const action = withKey({ type, params: defaultActionParams(type, others) });
    onChange([...actions, action]);
    onPage(action.key);
  };

  const remove = (key) => {
    onChange(actions.filter((a) => a.key !== key));
    onPage('list');
  };

  /** Back from the fields. An action that was only looked at does not stay. */
  const leave = () => {
    const { type, params } = open;
    const untouched = JSON.stringify(params) === JSON.stringify(defaultActionParams(type, others));
    if (untouched && !actionDetail(open, flows, profiles)) remove(open.key);
    else onPage('list');
  };

  if (showing === 'pick') {
    return (
      <div ref={root} className="auto-page">
        {actions.length > 0 ? (
          <Button variant="ghost" size="sm" className="auto-page__back" onClick={() => onPage('list')}>
            <ArrowLeft size={11} aria-hidden="true" />
            {COPY.all}
          </Button>
        ) : null}
        <TilePicker columns={2} ariaLabel={COPY.aria} options={options} value={null} onChange={pick} />
      </div>
    );
  }

  if (open) {
    const Icon = actionIcon(open.type);
    const label = actionLabel(open.type);
    return (
      <div ref={root} className="auto-page">
        <div className="auto-page__head">
          <IconButton size="sm" label={COPY.all} onClick={leave}><ArrowLeft size={13} /></IconButton>
          <IconTile tone="accent"><Icon size={12} /></IconTile>
          <span className="w-row-title auto-page__title">{label}</span>
          <IconButton size="sm" className="um-icon-btn--danger" label={COPY.remove(label)} onClick={() => remove(open.key)}>
            <Trash3Fill size={12} />
          </IconButton>
        </div>
        <div className="auto-page__fields">
          <ActionParams
            key={open.key}
            action={open}
            profiles={others}
            trigger={trigger}
            onParamChange={(name, value) =>
              onChange(actions.map((a) => (a.key === open.key ? { ...a, params: { ...a.params, [name]: value } } : a)))}
            onRecordOne={onOpenFlows}
          />
        </div>
      </div>
    );
  }

  const renderAction = (key, { handle }) => {
    const action = byKey(key);
    if (!action) return null;
    const label = actionLabel(action.type);
    const detail = actionDetail(action, flows, profiles);
    return (
      <div className="um-sort__item-row">
        {actions.length > 1 ? handle : null}
        <ItemToggle
          data-action={key}
          icon={actionIcon(action.type)}
          name={label}
          detail={detail || COPY.unfinished}
          tone={detail ? undefined : 'danger'}
          onToggle={() => onPage(key)}
        />
        <IconButton size="sm" className="um-icon-btn--danger" label={COPY.remove(label)} onClick={() => remove(key)}>
          <Trash3Fill size={12} />
        </IconButton>
      </div>
    );
  };

  // On a schedule or a website, some actions still wait for an open new tab.
  // The other triggers say so once, next to the trigger itself.
  const waiting = [
    ...new Set(actions.filter((a) => !runsWithoutNewTab(trigger, a)).map((a) => `"${actionLabel(a.type)}"`)),
  ];
  const oneByOne = trigger.type === 'schedule' || trigger.type === 'app';

  return (
    <div ref={root} className="auto-page">
      <SortableList
        ids={actions.map((a) => a.key)}
        onReorder={(order) => onChange(order.map(byKey))}
        labelFor={(key) => actionLabel(byKey(key)?.type)}
        renderItem={renderAction}
      />
      <Button variant="soft" size="sm" className="auto-page__add" data-add="" onClick={() => onPage('pick')}>
        <PlusLg size={10} aria-hidden="true" />
        {COPY.add}
      </Button>
      {trigger.type === 'profile' && actions.some((a) => a.type === 'activateProfile') ? (
        <FieldNote tone="warn">{COPY.noSwitchHere}</FieldNote>
      ) : null}
      {oneByOne && waiting.length > 0 ? (
        <FieldNote>{COPY.someNeedTab(joinWords(waiting), waiting.length)}</FieldNote>
      ) : null}
    </div>
  );
}
