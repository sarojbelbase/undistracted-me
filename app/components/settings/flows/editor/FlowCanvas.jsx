/**
 * FlowCanvas: the steps of a flow drawn as a connected graph.
 *
 * Start and Done bracket a lane of steps joined by lines. Between two steps a
 * small plus adds a wait (or a pause for you, at the top level). A step reads
 * like an action in a routine: drag its handle or use the keyboard to reorder
 * it, click it to open its fields. An If splits into two lanes side by side
 * (stacked when nested), a For each draws its steps as an indented loop.
 *
 * The number swaps for the drag handle on hover, and a checkbox appears next to
 * a top-level step so several of them can be wrapped in an If or a For each.
 *
 * @since 5.4.0
 */
import { useRef, useState } from 'react';
import {
  ClockFill,
  CursorFill,
  ExclamationTriangleFill,
  EyeFill,
  LockFill,
  PersonFill,
  PlusLg,
  XLg,
} from '../../../../icons';
import { ActionMenu } from '../../../ui/ActionMenu';
import { Button } from '../../../ui/Button';
import { Checkbox } from '../../../ui/Checkbox';
import { IconButton } from '../../../ui/IconButton';
import { SortableList } from '../../../ui/SortableList';
import { newPauseStep, newWaitStep } from '../../../../flows/flowTree';
import { ItemToggle } from '../../routines/ItemToggle';
import { FLOWS_COPY } from '../copy';
import { originHost, runReason, STEP_ICONS, stepDetail, stepLabel } from '../stepLabels';
import { useEditor } from './editorContext';
import { StepFields } from './StepFields';

const COPY = FLOWS_COPY.steps;

const ROOT = { parentId: null };

/** The line between two steps, with a plus that adds one at `index`. */
function Link({ lane, index, where, root }) {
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
      label: COPY.addWait,
      icon: <ClockFill size={13} />,
      onSelect: () => ed.addStep(lane, index, newWaitStep()),
    },
    // A pause stops the whole flow to ask you, so it only fits at the top level.
    ...(root
      ? [
          {
            label: COPY.addPause,
            icon: <PersonFill size={13} />,
            onSelect: () => ed.addStep(lane, index, newPauseStep()),
          },
        ]
      : []),
  ];

  return (
    <div className="fg-link">
      <span className="fg-link__line" aria-hidden="true" />
      <Button
        variant="bare"
        className="fg-link__add"
        aria-label={COPY.add(where)}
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

/** The detail a step types: a lock for a hidden one, an eye for a visible one. */
function DetailChip({ step }) {
  const ed = useEditor();
  const input = step.input ? ed.inputs.find((i) => i.id === step.input) : null;
  if (!input) return null;
  const Icon = input.kind === 'secret' ? LockFill : EyeFill;
  return (
    <span className="w-row-meta fg-chip" title={input.hint || undefined}>
      <Icon size={10} aria-hidden="true" />
      {input.label}
    </span>
  );
}

function Node({ step, handle, selectable }) {
  const ed = useEditor();
  const open = ed.openId === step.id;
  const failed = ed.failedId === step.id;
  const isBlock = step.type === 'if' || step.type === 'each';
  const problems = ed.problemsByStep.get(step.id) ?? [];
  const worst = problems.find((p) => p.level === 'error') ?? problems.find((p) => p.level === 'warn');
  const detail = failed
    ? runReason(ed.failReason) || FLOWS_COPY.reasons.other
    : [stepDetail(step), step.optional && COPY.skipped].filter(Boolean).join('. ');
  const cls = [
    'fg-node',
    open && 'fg-node--open',
    (failed || worst?.level === 'error') && 'fg-node--bad',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cls} data-step-id={step.id}>
      <span className="fg-port fg-port--in" aria-hidden="true" />
      <div className="um-sort__item-row">
        {selectable && (
          <Checkbox
            size={15}
            className="fg-node__check"
            checked={ed.selectedIds.includes(step.id)}
            aria-label={COPY.select(stepLabel(step))}
            onChange={() => ed.toggleSelect(step.id)}
          />
        )}
        <span className="fg-node__lead">
          <span className="w-row-meta fg-node__num" aria-hidden="true">
            {ed.numbers.get(step.id) ?? ''}
          </span>
          {handle}
        </span>
        <ItemToggle
          icon={STEP_ICONS[step.type] ?? CursorFill}
          name={stepLabel(step)}
          detail={detail}
          tone={failed ? 'danger' : undefined}
          open={open}
          onToggle={() => ed.setOpenId(open ? null : step.id)}
        >
          <DetailChip step={step} />
          {worst ? (
            <span role="img" aria-label={worst.text} title={worst.text} className="fg-node__flag" data-tone={worst.level}>
              <ExclamationTriangleFill size={12} />
            </span>
          ) : null}
        </ItemToggle>
        <IconButton
          size="sm"
          className="um-icon-btn--danger"
          label={isBlock ? COPY.removeBlock : COPY.removeStep}
          onClick={() => ed.removeStep(step.id)}
        >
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
          <span className="fg-fork__stem" aria-hidden="true" />
          <span className="w-row-meta fg-tag">{COPY.loop}</span>
          <Lane lane={{ parentId: step.id, lane: 'body' }} steps={step.body} depth={depth + 1} />
        </div>
      )}
      <Link lane={lane} index={index + 1} where={COPY.after(stepLabel(step))} root={root} />
    </div>
  );
}

function Fork({ step, depth }) {
  return (
    <div className={`fg-fork${depth > 0 ? ' fg-fork--stack' : ''}`}>
      <span className="fg-fork__stem" aria-hidden="true" />
      <div className="fg-fork__cols">
        {['then', 'else'].map((name) => (
          <div key={name} className="fg-branch">
            <span className="w-row-meta fg-tag">{COPY[name]}</span>
            <Lane lane={{ parentId: step.id, lane: name }} steps={step[name]} depth={depth + 1} />
          </div>
        ))}
      </div>
      <span className="fg-fork__stem" aria-hidden="true" />
    </div>
  );
}

function Lane({ lane, steps, depth }) {
  const ed = useEditor();
  const find = (id) => steps.find((s) => s.id === id);
  return (
    <div className="fg-lane">
      <Link lane={lane} index={0} where={COPY.atStart} root={depth === 0} />
      {steps.length === 0 && depth > 0 ? <p className="w-row-meta fg-lane__empty">{COPY.nothing}</p> : null}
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

/** Appears while steps are ticked and stays in view while the graph scrolls. */
function SelectionBar({ count }) {
  const ed = useEditor();
  return (
    <div className="fg-wrapbar" role="toolbar" aria-label={COPY.selection.aria}>
      <span className="w-row-title fg-wrapbar__count">{COPY.selection.count(count)}</span>
      {['if', 'each'].map((type) => (
        <Button key={type} variant="soft" size="sm" disabled={!ed.canWrap} onClick={() => ed.wrapSelected(type)}>
          {COPY.selection[type]}
        </Button>
      ))}
      <Button variant="ghost" size="sm" onClick={ed.clearSelection}>
        {COPY.selection.clear}
      </Button>
      {ed.canWrap ? null : <span className="w-row-meta fg-wrapbar__hint">{COPY.selection.hint}</span>}
    </div>
  );
}

export function FlowCanvas({ steps, startUrl }) {
  const ed = useEditor();
  const count = ed.selectedIds.length;
  return (
    <div className={`fg${count > 0 ? ' fg--selecting' : ''}`}>
      <div className="fg-cap w-row-title">
        <span className="fg-cap__dot" aria-hidden="true" />
        {COPY.start}
        {startUrl ? <span className="w-row-meta">{originHost(startUrl) || startUrl}</span> : null}
        <span className="fg-port fg-port--out" aria-hidden="true" />
      </div>
      <Lane lane={ROOT} steps={steps} depth={0} />
      <div className="fg-cap w-row-title">
        <span className="fg-port fg-port--in" aria-hidden="true" />
        <span className="fg-cap__dot" aria-hidden="true" />
        {COPY.done}
      </div>
      {count > 0 ? <SelectionBar count={count} /> : null}
    </div>
  );
}
