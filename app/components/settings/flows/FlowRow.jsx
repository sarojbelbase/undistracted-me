/**
 * FlowRow: one flow in the Flows list.
 *
 * Reuses the routine row shell (rt-row) with a Cursor tile, a two-line body
 * (name / status) and at most two controls: Run (Stop while running) and the
 * overflow menu (Edit, Run now, Duplicate, Delete). Flows have no enable
 * toggle, records have no on/off. The second line also says how many details
 * the flow holds and how many routines run it.
 *
 * @since 5.4.0
 */

import { useRef, useState } from 'react';
import {
  CursorFill,
  PauseFill,
  PlayFill,
  ThreeDotsVertical,
  Pencil,
  Trash,
  Download,
} from '../../../icons';
import { IconTile } from '../../ui/IconTile';
import { IconButton } from '../../ui/IconButton';
import { ActionMenu } from '../../ui/ActionMenu';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { TintedChip } from '../../ui/TintedChip';
import { FilesFillIcon } from '../../../assets/svg/FilesFillIcon';
import { flowStatus, unattendedFix } from './stepLabels';
import { Button } from '../../ui/Button';

const TONE_CLASS = {
  accent: 'fl-row__status--accent',
  danger: 'fl-row__status--danger',
  warn: 'fl-row__status--warn',
  muted: '',
};

export function FlowRow({
  flow,
  run,
  activeRun,
  ageLabel,
  usage = [],
  onOpen,
  onRun,
  onStop,
  onDuplicate,
  onExport,
  onDelete,
}) {
  const [menuAnchor, setMenuAnchor] = useState(null);
  const moreRef = useRef(null);
  const running = activeRun?.flowId === flow.id && !activeRun?.waiting;
  const status = flowStatus({ flow, run, activeRun, ageLabel });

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

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const counts = [plural(flow.stepCount, 'step')];
  if (flow.inputCount > 0) counts.push(plural(flow.inputCount, 'detail'));
  const usedIn = usage.length > 0 ? `In ${plural(usage.length, 'routine')}` : '';
  const label = `${flow.name}. ${counts.join(', ')}. ${status.text}.${usedIn ? ` ${usedIn}.` : ''}`;

  return (
    <div className="rt-row" role="listitem">
      <Button variant="bare" type="button" className="rt-row__body" onClick={onOpen} aria-label={label}>
        <IconTile size="lg" tone="accent">
          <CursorFill size={15} />
        </IconTile>
        <span className="rt-row__main">
          <span className="rt-row__title">{flow.name}</span>
          <span className="rt-row__when">
            <span className="fl-row__steps">{counts.join(', ')}</span>
            <span className="rt-row__dot" aria-hidden="true" />
            <span className={`rt-row__status ${TONE_CLASS[status.tone] ?? ''}`}>
              {status.text}
            </span>
            {usedIn ? (
              <>
                <span className="rt-row__dot" aria-hidden="true" />
                <span className="fl-row__use">{usedIn}</span>
              </>
            ) : null}
            {flow.flags?.allowUnattended && !unattendedFix(flow) ? (
              <TintedChip size="sm" className="fl-row__chip">
                On its own
              </TintedChip>
            ) : null}
          </span>
        </span>
      </Button>
      <div className="rt-row__controls">
        {running ? (
          <IconButton label={`Stop ${flow.name}`} size="sm" onClick={onStop}>
            <PauseFill size={13} />
          </IconButton>
        ) : (
          <IconButton
            label={`Run ${flow.name}`}
            size="sm"
            disabled={Boolean(activeRun)}
            onClick={onRun}
          >
            <PlayFill size={13} />
          </IconButton>
        )}
        <IconButton label="More" size="sm" onClick={openMenu}>
          <ThreeDotsVertical size={13} />
        </IconButton>
      </div>

      {menuAnchor && (
        <ActionMenu
          anchor={menuAnchor}
          triggerRef={moreRef}
          onClose={() => setMenuAnchor(null)}
          items={[
            { label: 'Edit', icon: <Pencil size={13} />, onSelect: onOpen },
            {
              label: 'Run now',
              icon: <PlayFill size={13} />,
              onSelect: onRun,
              disabled: Boolean(activeRun),
            },
            {
              label: 'Duplicate',
              icon: <FilesFillIcon size={13} />,
              onSelect: onDuplicate,
            },
            { label: 'Export', icon: <Download size={13} />, onSelect: onExport },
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
