/**
 * RoutineRow: one routine in the Routines list (settings scale).
 *
 * Renders the lead tile (solid accent + profile icon), a three-line body
 * (name / trigger + status / action tiles) and, at most, three controls:
 * Run (manual triggers only), the overflow menu (Edit, Run now, Duplicate,
 * Delete) and the enable Toggle. Off routines dim the title and lead tile
 * only, never the controls.
 *
 * @since 5.1.0
 */

import { useRef, useState } from 'react';
import { PlayFill, ThreeDotsVertical, Pencil, Trash } from '../../../icons';
import { IconTile } from '../../ui/IconTile';
import { IconButton } from '../../ui/IconButton';
import { Toggle } from '../../ui/Toggle';
import { ActionMenu } from '../../ui/ActionMenu';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { ProfileIcon, colorHex } from '../profileVisuals';
import { FilesFillIcon } from '../../../assets/svg/FilesFillIcon';
import { TRIGGER_META, ACTION_META, triggerSummary, actionSummary } from './labels';
import { nextScheduleRun, routineStatus } from '../../../profiles/routines';
import { useAgeLabel } from '../../../hooks/useAgeLabel';
import { useFlowsStore } from '../../../flows/useFlowsStore';
import { Button } from '../../ui/Button';

export function RoutineRow({
  routine,
  isDark,
  lastRunAt,
  onOpen,
  onRun,
  onToggle,
  onDuplicate,
  onDelete,
}) {
  const ageLabel = useAgeLabel(lastRunAt);
  const flows = useFlowsStore((s) => s.flows);
  const next =
    routine.trigger.type === 'schedule' ? nextScheduleRun(routine.trigger, new Date()) : null;
  const TriggerIcon = TRIGGER_META[routine.trigger.type].Icon;
  const status = routineStatus({ routine, lastRunAt, nextRun: next, ageLabel, now: new Date() });
  const label = `${routine.name}. ${triggerSummary(routine.trigger)}. ${routine.actions
    .map((action) => actionSummary(action, flows))
    .join(', ')}`;

  const [menuAnchor, setMenuAnchor] = useState(null);
  const moreRef = useRef(null);

  const openMenu = (e) => {
    e.stopPropagation();
    moreRef.current = e.currentTarget;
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

  return (
    <div className={`rt-row${routine.enabled ? '' : ' rt-row--off'}`} role="listitem">
      <Button variant="bare" type="button" className="rt-row__body" onClick={onOpen} aria-label={label}>
        <IconTile size="lg" tone="solid" color={colorHex(routine.color, isDark)}>
          <ProfileIcon name={routine.icon} size={15} color="var(--w-on-solid)" />
        </IconTile>
        <span className="rt-row__main">
          <span className="rt-row__title">{routine.name}</span>
          <span className="rt-row__when">
            <TriggerIcon size={11} aria-hidden="true" />
            <span className="rt-row__when-text">{triggerSummary(routine.trigger)}</span>
            <span className="rt-row__dot" aria-hidden="true" />
            <span className="rt-row__status">{status}</span>
          </span>
          <span className="rt-row__then">
            {routine.actions.slice(0, 5).map((a, i) => {
              const Glyph = ACTION_META[a.type].Icon;
              return (
                <IconTile key={i} size="sm" tone="accent" title={actionSummary(a)}>
                  <Glyph size={11} />
                </IconTile>
              );
            })}
            {routine.actions.length > 5 ? (
              <span className="w-micro rt-row__more">+{routine.actions.length - 5}</span>
            ) : null}
          </span>
        </span>
      </Button>
      <div className="rt-row__controls">
        {routine.trigger.type === 'manual' ? (
          <IconButton label={`Run ${routine.name}`} size="sm" onClick={onRun}>
            <PlayFill size={13} />
          </IconButton>
        ) : null}
        <IconButton label="More" size="sm" onClick={openMenu}>
          <ThreeDotsVertical size={13} />
        </IconButton>
        <Toggle
          checked={routine.enabled}
          ariaLabel={`Enable ${routine.name}`}
          onChange={onToggle}
        />
      </div>

      {menuAnchor && (
        <ActionMenu
          anchor={menuAnchor}
          triggerRef={moreRef}
          onClose={() => setMenuAnchor(null)}
          items={[
            { label: 'Edit', icon: <Pencil size={13} />, onSelect: onOpen },
            { label: 'Run now', icon: <PlayFill size={13} />, onSelect: onRun },
            { label: 'Duplicate', icon: <FilesFillIcon size={13} />, onSelect: onDuplicate },
            { divider: true },
            {
              content: (
                <ConfirmButton
                  role="menuitem"
                  danger
                  label="Delete"
                  onConfirm={onDelete}
                  className="um-menu__item um-menu__item--danger"
                  style={{ justifyContent: 'flex-start', width: '100%', gap: 8 }}
                >
                  <span className="um-menu__icon">
                    <Trash size={13} />
                  </span>
                  <span className="um-menu__label-text">Delete</span>
                </ConfirmButton>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
