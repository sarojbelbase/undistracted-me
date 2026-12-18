/**
 * FlowCanvas: the steps of a flow drawn as a connected graph.
 *
 * Start and Done caps bracket a lane of nodes joined by lines, each node with
 * a port ring at its top and bottom. Between nodes a small plus adds a wait
 * (or a "you do this part" pause at the top level). Drag a node by its handle
 * to reorder within its lane. An `if` splits into Then and Else lanes side by
 * side (stacked when nested); a `for each` draws its body as an indented loop.
 *
 * The step number swaps for the drag handle on hover, and a checkbox appears
 * on hover so top-level steps can be wrapped in an `if` or `for each`.
 *
 * @since 5.4.0
 */
import { useRef, useState } from 'react';
import {
  CursorFill,
  ClockFill,
  ExclamationTriangleFill,
  LockFill,
  PersonFill,
  PlusLg,
  SlashCircleFill,
  XLg,
} from '../../../../icons';
import { IconTile } from '../../../ui/IconTile';
import { IconButton } from '../../../ui/IconButton';
import { Button } from '../../../ui/Button';
import { Checkbox } from '../../../ui/Checkbox';
import { ActionMenu } from '../../../ui/ActionMenu';
import { SortableList } from '../../../ui/SortableList';
import { newPauseStep, newWaitStep } from '../../../../flows/flowTree';
import { originHost, STEP_ICONS, RUN_REASON_LABELS, stepDetail, stepLabel } from '../stepLabels';
import { StepFields } from './StepFields';
import { useEditor } from './editorContext';

const ROOT = { parentId: null };

/** The line between two nodes, with a plus that adds a step at `index`. */
function Link({ lane, index, label, root }) {
  const ed = useEditor();
  const [anchor, setAnchor] = useState(null);
  const triggerRef = useRef(null);

  const open = (e) => {
    triggerRef.current = e.currentTarget;
    const r = e.currentTarget.getBoundingClientRect();
    setAnchor({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
  };

  const items = [
    {
      label: 'Wait',
      icon: <ClockFill size={13} />,
      onSelect: () => ed.addStep(lane, index, newWaitStep()),
    },
    // A pause needs the whole flow to stop and ask, so it only fits at the top level.
    ...(root
      ? [
          {
            label: 'Pause for me',
            icon: <PersonFill size={13} />,
            onSelect: () => ed.addStep(lane, index, newPauseStep()),
          },
        ]
      : []),
  ];

  return (
    <div className="fg-link">
      <span className="fg-link__line" aria-hidden="true" />
      <Button variant="bare"
        type="button"
        className="fg-link__add"
        aria-label={`Add a step ${label}`}
        aria-haspopup="menu"
        onClick={open}
      >
        <PlusLg size={9} />
      </Button>
      <span className="fg-link__line" aria-hidden="true" />
      {anchor && (
        <ActionMenu anchor={anchor} triggerRef={triggerRef} onClose={() => setAnchor(null)} items={items} />
      )}
    </div>
  );
}

function Chips({ step }) {
  const ed = useEditor();
  const input = step.input ? ed.inputs.find((i) => i.id === step.input) : null;
  if (!input) return null;
  return (
    <span className="fg-chip" title={input.hint || undefined}>
      <LockFill size={9} aria-hidden="true" />
      {input.label}
    </span>
  );
}

function Node({ step, handle, selectable }) {
  const ed = useEditor();
  const Glyph = STEP_ICONS[step.type] ?? CursorFill;
  const open = ed.openId === step.id;
  const failed = ed.failedId === step.id;
  const number = ed.numbers.get(step.id);
  const isBlock = step.type === 'if' || step.type === 'each';
  const problems = ed.problemsByStep.get(step.id) ?? [];
  const worst = problems.find((p) => p.level === 'error') ?? problems.find((p) => p.level === 'warn');
  const detail = failed ? RUN_REASON_LABELS[ed.failReason] ?? 'It stopped here' : stepDetail(step);
  const cls = [
    'fg-node',
    open && 'fg-node--open',
    failed && 'fg-node--bad',
    worst?.level === 'error' && 'fg-node--error',
    isBlock && 'fg-node--block',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cls} data-step-id={step.id}>
      <span className="fg-port fg-port--in" aria-hidden="true" />
      <div className="fg-node__row">
        {selectable && (
          <Checkbox
            size={15}
            className="fg-node__check"
            checked={ed.selectedIds.includes(step.id)}
            aria-label={`Select ${stepLabel(step)}`}
            onChange={() => ed.toggleSelect(step.id)}
          />
        )}
        <span className="fg-node__lead">
          <span className="fg-node__num" aria-hidden="true">
            {number ?? ''}
          </span>
          {handle}
        </span>
        <Button variant="bare"
          type="button"
          className="fg-node__body"
          onClick={() => ed.setOpenId(open ? null : step.id)}
          aria-expanded={open}
        >
          <IconTile size="sm" tone="accent">
            <Glyph size={11} />
          </IconTile>
          <span className="fg-node__main">
            <span className="fg-node__label">
              {stepLabel(step)}
              {step.optional ? (
                <SlashCircleFill size={11} className="fg-node__optional" title="Skipped if missing" />
              ) : null}
            </span>
            <span className="fg-node__detail">{detail}</span>
          </span>
        </Button>
        <Chips step={step} />
        {worst ? (
          <ExclamationTriangleFill
            size={12}
            className={`fg-node__flag fg-node__flag--${worst.level}`}
            title={worst.text}
          />
        ) : null}
        <IconButton label={isBlock ? 'Remove block' : 'Remove step'} size="sm" onClick={() => ed.removeStep(step.id)}>
          <XLg size={11} />
        </IconButton>
      </div>
      {open && <StepFields step={step} />}
      <span className="fg-port fg-port--out" aria-hidden="true" />
    </div>
  );
}

function Item({ step, handle, lane, index, depth }) {
  const root = depth === 0;
  return (
    <div className="fg-item">
      <div className="fg-item__node">
        <Node step={step} handle={handle} selectable={root} />
      </div>
      {step.type === 'if' && <Fork step={step} depth={depth} />}
      {step.type === 'each' && (
        <div className="fg-loop">
          <span className="fg-loop__tag">Repeat for each match</span>
          <Lane lane={{ parentId: step.id, lane: 'body' }} steps={step.body} depth={depth + 1} />
        </div>
      )}
      <Link lane={lane} index={index + 1} label={`after ${stepLabel(step)}`} root={root} />
    </div>
  );
}

function Fork({ step, depth }) {
  const stacked = depth > 0;
  return (
    <div className={`fg-fork${stacked ? ' fg-fork--stack' : ''}`}>
      <span className="fg-fork__stem" aria-hidden="true" />
      <div className="fg-fork__cols">
        <div className="fg-branch">
          <span className="fg-branch__tag">Then</span>
          <Lane lane={{ parentId: step.id, lane: 'then' }} steps={step.then} depth={depth + 1} />
        </div>
        <div className="fg-branch">
          <span className="fg-branch__tag">Else</span>
          <Lane lane={{ parentId: step.id, lane: 'else' }} steps={step.else} depth={depth + 1} />
        </div>
      </div>
      <span className="fg-fork__stem" aria-hidden="true" />
    </div>
  );
}

function Lane({ lane, steps, depth, startLabel = 'the start' }) {
  const ed = useEditor();
  const find = (id) => steps.find((s) => s.id === id);
  return (
    <div className={`fg-lane${depth === 0 ? ' fg-lane--root' : ' fg-lane--branch'}`}>
      <Link lane={lane} index={0} label={`at ${startLabel}`} root={depth === 0} />
      {steps.length === 0 && depth > 0 ? <p className="fg-lane__empty">Nothing happens</p> : null}
      {steps.length > 0 && (
        <SortableList
          ids={steps.map((s) => s.id)}
          labelFor={(id) => stepLabel(find(id))}
          onReorder={(ids) => ed.setLane(lane, ids.map(find).filter(Boolean))}
          renderItem={(id, { handle }) => {
            const step = find(id);
            if (!step) return null;
            return <Item step={step} handle={handle} lane={lane} index={steps.indexOf(step)} depth={depth} />;
          }}
        />
      )}
    </div>
  );
}

export function FlowCanvas({ steps, startUrl }) {
  const ed = useEditor();
  const count = ed.selectedIds.length;
  return (
    <div className={`fg${count > 0 ? ' fg--selecting' : ''}`}>
      <div className="fg-cap fg-cap--start">
        <span className="fg-cap__dot" aria-hidden="true" />
        Start
        {startUrl ? <span className="fg-cap__host">{originHost(startUrl) || startUrl}</span> : null}
        <span className="fg-port fg-port--out" aria-hidden="true" />
      </div>
      <Lane lane={ROOT} steps={steps} depth={0} />
      <div className="fg-cap fg-cap--done">
        <span className="fg-port fg-port--in" aria-hidden="true" />
        <span className="fg-cap__dot" aria-hidden="true" />
        Done
      </div>

      {count > 0 && (
        <div className="fg-wrapbar" role="toolbar" aria-label="Selected steps">
          <span className="fg-wrapbar__count">{count} selected</span>
          <Button variant="soft" size="sm" disabled={!ed.canWrap} onClick={() => ed.wrapSelected('if')}>
            Wrap in If
          </Button>
          <Button variant="soft" size="sm" disabled={!ed.canWrap} onClick={() => ed.wrapSelected('each')}>
            Wrap in For each
          </Button>
          <Button variant="ghost" size="sm" onClick={ed.clearSelection}>
            Clear
          </Button>
          {!ed.canWrap && (
            <span className="fg-wrapbar__hint">Pick steps that sit next to each other, starting with one that has an element.</span>
          )}
        </div>
      )}
    </div>
  );
}
