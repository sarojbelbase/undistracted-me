/**
 * ActionList: the "Then" action editor for the routine editor (5.1.0 R-05).
 *
 * Renders one card per action with a 24px accent tile, the action label, a
 * one-line param summary and up/down/remove controls. Clicking a row expands
 * that action's parameter editor (one at a time; a newly added action opens
 * expanded). The "Add action" button opens a grouped ActionMenu and adds the
 * chosen type with `defaultActionParams`, never a silent `notify`.
 *
 * @since 5.1.0
 */

import { useRef, useState } from 'react';
import {
  CaretUpFill,
  CaretDownFill,
  XLg,
  PlusLg,
  ExclamationCircleFill,
} from '../../../icons';
import { IconTile } from '../../ui/IconTile';
import { IconButton } from '../../ui/IconButton';
import { Button } from '../../ui/Button';
import { ActionMenu } from '../../ui/ActionMenu';
import { ROUTINE_ACTION_TYPES, runsWithoutNewTab } from '../../../profiles/routines';
import { useFlowsStore } from '../../../flows/useFlowsStore';
import { ACTION_META, actionSummary } from './labels';
import { ActionParams, defaultActionParams } from './ActionParams';

const ACTION_GROUP_ORDER = ['Profile and look', 'Focus', 'Open', 'Flows', 'Inform'];

function swap(array, i, j) {
  const next = array.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function ActionList({ actions, trigger, profiles, instances, onChange, onOpenFlows }) {
  const flows = useFlowsStore((s) => s.flows);
  const [openIndex, setOpenIndex] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const addRef = useRef(null);

  const toggle = (i) => setOpenIndex((cur) => (cur === i ? null : i));

  const move = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= actions.length) return;
    onChange(swap(actions, index, target));
    setOpenIndex((cur) => {
      if (cur === index) return target;
      if (cur === target) return index;
      return cur;
    });
  };

  const remove = (index) => {
    onChange(actions.filter((_, i) => i !== index));
    setOpenIndex((cur) => {
      if (cur === index) return null;
      if (cur > index) return cur - 1;
      return cur;
    });
  };

  const addAction = (type) => {
    onChange([...actions, { type, params: defaultActionParams(type, profiles) }]);
    setOpenIndex(actions.length);
    setMenuAnchor(null);
  };

  const openMenu = (e) => {
    e.stopPropagation();
    addRef.current = e.currentTarget;
    const r = e.currentTarget.getBoundingClientRect();
    setMenuAnchor({
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    });
  };

  const menuItems = [];
  ACTION_GROUP_ORDER.forEach((group) => {
    const types = ROUTINE_ACTION_TYPES.filter((t) => ACTION_META[t].group === group);
    if (types.length === 0) return;
    if (menuItems.length > 0) menuItems.push({ divider: true });
    types.forEach((t) => {
      const Glyph = ACTION_META[t].Icon;
      menuItems.push({
        label: ACTION_META[t].label,
        icon: <Glyph size={13} />,
        onSelect: () => addAction(t),
      });
    });
  });

  return (
    <div className="rt-actions">
      {actions.length === 0 && <span className="rt-actions__empty">No actions yet.</span>}

      {actions.map((action, i) => {
        const Glyph = ACTION_META[action.type].Icon;
        const label = ACTION_META[action.type].label;
        const summary = actionSummary(action, flows);
        const open = openIndex === i;
        const needsTab = !runsWithoutNewTab(trigger, action);
        return (
          <div key={i} className={`rt-action${open ? ' rt-action--open' : ''}`}>
            <div className="rt-action__row">
              <Button variant="bare"
                type="button"
                className="rt-action__body"
                onClick={() => toggle(i)}
                aria-expanded={open}
              >
                <IconTile size="md" tone="accent">
                  <Glyph size={13} />
                </IconTile>
                <span className="rt-action__main">
                  <span className="rt-action__label">{label}</span>
                  {summary !== label ? (
                    <span className="rt-action__summary">{summary}</span>
                  ) : null}
                </span>
              </Button>
              <span className="rt-action__controls">
                <IconButton
                  label="Move action up"
                  size="sm"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <CaretUpFill size={11} />
                </IconButton>
                <IconButton
                  label="Move action down"
                  size="sm"
                  disabled={i === actions.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <CaretDownFill size={11} />
                </IconButton>
                <IconButton label="Remove action" size="sm" onClick={() => remove(i)}>
                  <XLg size={11} />
                </IconButton>
              </span>
            </div>

            {needsTab && (
              <div className="rt-action__warn">
                <ExclamationCircleFill size={11} aria-hidden="true" />
                <span>Runs when a new tab is open</span>
              </div>
            )}

            {open && (
              <ActionParams
                action={action}
                profiles={profiles}
                instances={instances}
                trigger={trigger}
                onRecordOne={onOpenFlows}
                onParamChange={(key, value) =>
                  onChange(
                    actions.map((a, idx) =>
                      idx === i ? { ...a, params: { ...a.params, [key]: value } } : a,
                    ),
                  )
                }
              />
            )}
          </div>
        );
      })}

      <Button variant="secondary" className="rt-actions__add" onClick={openMenu}>
        <PlusLg size={13} />
        Add action
      </Button>

      {menuAnchor && (
        <ActionMenu
          anchor={menuAnchor}
          triggerRef={addRef}
          onClose={() => setMenuAnchor(null)}
          items={menuItems}
        />
      )}
    </div>
  );
}
