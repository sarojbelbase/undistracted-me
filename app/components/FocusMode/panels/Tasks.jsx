/**
 * Tasks panel: Google Tasks integration for Focus Mode.
 *
 * States:
 *   • Collapsed pill: shows remaining count, springs open on click.
 *   • Expanded panel: task list (connected) or connect CTA (not connected).
 */
import { useState, useRef, useEffect } from 'react';
import {
  FM_CARD_SURFACE, FM_FLOAT_SURFACE, FM_CARD_BORDER, FM_CARD_SHADOW, FM_PILL_SHADOW,
  FM_SURFACE, FM_SURFACE_2, FM_BORDER, FM_DIVIDER,
  FM_INK_1, FM_INK_2, FM_INK_4,
  FM_SUCCESS, FM_SUCCESS_BG, FM_SUCCESS_BORDER,
  FM_TOGGLE_OFF_BG,
  getTokens,
} from '../theme';
import { Trash3Fill } from '../../../icons';
import { CloseIcon } from '../../../assets/svg/CloseIcon';
import { Input } from '../../ui/Input';
import { Button } from '../../ui/Button';
import { Bones } from '../../ui/Bones';
import { TASKS_COPY } from '../../../widgets/tasks/copy';
import { KeepAsText, TitleInput, useTitleDate } from '../../ui/TitleWithDate';
import { withoutSpans } from '../../../utilities/typedDate';

// ─── Design tokens ────────────────────────────────────────────────────────────
// All surface tokens reference FM_* constants: always dark glass, never CSS vars.

const HOVER_BG = FM_SURFACE;
const SECTION_BORDER = `1px solid ${FM_DIVIDER}`;
const OUTER_BORDER = `1px solid ${FM_CARD_BORDER}`;
const DIM = FM_INK_4;
const MED = FM_INK_2;
const BRIGHT = FM_INK_1;
const ACCENT = 'var(--w-accent)';
const ACCENT_FG = 'var(--w-accent-fg)';

// ─── Icons ────────────────────────────────────────────────────────────────────

const IconRefresh = ({ spinning }) => (
  <svg
    width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true"
    style={{ transition: 'transform 0.6s ease', transform: spinning ? 'rotate(360deg)' : 'none' }}
  >
    <path
      d="M12.5 7A5.5 5.5 0 1 1 9.5 2.14"
      stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"
    />
    <path d="M9.5 1v3.5H13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// ─── Checkbox ─────────────────────────────────────────────────────────────────

// A circle that matches the canvas TaskCheck shape (hollow ring, filled disc
// with a tick when done) inside a 24px hit target, keeping the panel's
// dark-glass tokens.
const CHECKBOX_CSS = `
  .fm-taskcheck__input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .fm-taskcheck__face { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; }
  .fm-taskcheck:hover .fm-taskcheck__ring { stroke: var(--w-accent); }
  .fm-taskcheck__input:focus-visible + .fm-taskcheck__face { outline: 2px solid var(--w-accent); outline-offset: 2px; }
  /* A finger never hovers: Delete must be seen before it is touched. */
  @media (hover: none) { .fm-task-delete { opacity: 1 !important; } }
  @media (pointer: coarse) {
    .fm-task-delete { position: relative; }
    .fm-task-delete::after { content: ''; position: absolute; inset: -6px; }
  }
`;

const Checkbox = ({ checked, onChange }) => (
  <label
    className="fm-taskcheck"
    style={{
      position: 'relative',
      display: 'inline-grid',
      placeItems: 'center',
      flexShrink: 0,
      width: 24,
      height: 24,
      cursor: 'pointer',
      lineHeight: 0,
    }}
  >
    <input
      type="checkbox"
      className="fm-taskcheck__input"
      checked={checked}
      onChange={onChange}
      aria-label={checked ? 'Mark as not done' : 'Mark as done'}
    />
    <span className="fm-taskcheck__face" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <circle
          className="fm-taskcheck__ring"
          cx="9" cy="9" r="7.25"
          strokeWidth="1.5"
          stroke={checked ? ACCENT : FM_BORDER}
          fill={checked ? ACCENT : 'transparent'}
          style={{ transition: 'stroke 0.15s, fill 0.15s' }}
        />
        {checked && (
          <path
            d="M5.6 9.2l2.4 2.4 4.4-4.6"
            stroke={ACCENT_FG}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </span>
  </label>
);

// ─── Task row ─────────────────────────────────────────────────────────────────

const TaskRow = ({ task, onToggle, onEdit, onDelete }) => {
  const [hovered, setHovered] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const inputRef = useRef(null);

  useEffect(() => { setDraft(task.title); }, [task.title]);

  const commitEdit = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== task.title) onEdit(task.id, trimmed);
    else setDraft(task.title);
  };

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  return (
    <li
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        minHeight: 36,
        padding: '0 12px 0 10px',
        borderRadius: 8,
        background: hovered ? HOVER_BG : 'transparent',
        transition: 'background 0.10s',
        listStyle: 'none',
      }}
    >
      <Checkbox checked={task.completed} onChange={() => onToggle(task.id)} />

      {editing ? (
        <Input unstyled
          ref={inputRef}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) commitEdit();
            if (e.key === 'Escape') {
              // Cancels the rename only, not Focus Mode.
              e.preventDefault();
              e.stopPropagation();
              setEditing(false);
              setDraft(task.title);
            }
          }}
          style={{
            flex: 1,
            background: FM_SURFACE_2,
            border: `1px solid ${FM_BORDER}`,
            borderRadius: 5,
            color: BRIGHT,
            fontSize: 12,
            padding: '2px 7px',
            outline: 'none',
            minWidth: 0,
          }}
        />
      ) : (
        <Button variant="bare"
          type="button"
          tabIndex={task.completed ? -1 : 0}
          onDoubleClick={() => !task.completed && setEditing(true)}
          onKeyDown={e => { if ((e.key === 'Enter' || e.key === 'F2') && !task.completed) setEditing(true); }}
          title={task.completed ? undefined : 'Double-click or press Enter to edit'}
          style={{
            flex: 1,
            fontSize: 12,
            lineHeight: 1.35,
            color: task.completed ? DIM : MED,
            textDecoration: task.completed ? 'line-through' : 'none',
            textDecorationColor: FM_BORDER,
            transition: 'color 0.15s',
            userSelect: 'none',
            cursor: task.completed ? 'default' : 'text',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            background: 'none',
            border: 'none',
            padding: 0,
            textAlign: 'left',
          }}
        >
          {task.title}
        </Button>
      )}

      <Button variant="bare"
        className="fm-task-delete"
        onClick={() => onDelete(task.id)}
        aria-label={`Delete task`}
        style={{
          flexShrink: 0,
          width: 24, height: 24,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'none', border: 'none',
          borderRadius: 6,
          cursor: 'pointer',
          color: FM_INK_4,
          opacity: hovered ? 1 : 0,
          transition: 'opacity 0.12s',
          padding: 0,
        }}
      >
        <Trash3Fill size={12} aria-hidden="true" />
      </Button>
    </li>
  );
};

// ─── Add task input ───────────────────────────────────────────────────────────

const AddTaskInput = ({ onAdd, centerOnDark = true }) => {
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const t = getTokens(centerOnDark);
  // "Call the bank tomorrow" is due tomorrow (ui/TitleWithDate.jsx).
  const read = useTitleDate(value, { want: 'date' });

  const commit = () => {
    if (!value.trim()) return;
    if (read.found) onAdd(withoutSpans(value, read.found.spans), { due: read.found.date });
    else onAdd(value.trim());
    setValue('');
  };

  return (
    <div style={{ padding: '8px 10px 10px', borderTop: SECTION_BORDER }}>
      {/* Above the field, so the field stays where it is when this shows. */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', color: t.textColor, marginBottom: read.found ? 6 : 0 }}>
        <KeepAsText read={read} chip />
      </div>
      <div
        className="fm-taskbox"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 10px',
          borderRadius: 9,
          background: focused ? t.pillBgFocused : t.pillBg,
          border: `1px solid ${focused ? t.pillBorderFoc : t.pillBorder}`,
          transition: 'background 0.15s, border-color 0.15s',
        }}
      >
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true" style={{ flexShrink: 0, opacity: 0.45 }}>
          <path d="M6 1v10M1 6h10" stroke={t.iconStroke} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <TitleInput
          read={read}
          value={value}
          onChange={setValue}
          aria-label="New task"
          onKeyDown={e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) commit(); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="New task…"
          className="fm-taskinput"
          style={{
            color: t.textColor,
            WebkitTextFillColor: t.textColor,
            caretColor: t.caret,
            fontSize: 12,
          }}
        />
        <style>{`.fm-taskinput::placeholder { color: ${t.placeholder}; }`}</style>
        {value.trim() && (
          <Button variant="bare"
            onClick={commit}
            style={{
              flexShrink: 0,
              background: ACCENT,
              color: ACCENT_FG,
              border: 'none',
              borderRadius: 6,
              padding: '2px 9px',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
              letterSpacing: '0.02em',
            }}
          >
            Add
          </Button>
        )}
      </div>
    </div>
  );
};

// ─── Skeleton rows ────────────────────────────────────────────────────────────

const SkeletonRow = ({ width = '70%' }) => (
  <li style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px 0 10px', listStyle: 'none' }}>
    <div style={{ width: 16, height: 16, borderRadius: '50%', background: FM_SURFACE_2, flexShrink: 0, margin: '0 4px' }} />
    <div style={{ height: 10, borderRadius: 5, background: FM_SURFACE_2, width }} />
  </li>
);

const SkeletonPanel = () => (
  <div className="um-sheet" style={{
    position: 'absolute', bottom: 'calc(100% + 10px)', right: 0,
    width: 300, borderRadius: 14, ...FM_FLOAT_SURFACE,
    border: OUTER_BORDER,
    boxShadow: FM_CARD_SHADOW,
    overflow: 'hidden',
    animation: 'panelCardIn 0.22s cubic-bezier(0.16,1,0.3,1) both',
  }}>
    <div style={{ padding: '11px 12px 10px', borderBottom: SECTION_BORDER }}>
      <div style={{ height: 9, width: 40, borderRadius: 4, background: FM_SURFACE_2 }} />
    </div>
    <ul style={{ margin: 0, padding: '4px 0', listStyle: 'none' }}>
      <SkeletonRow width="72%" />
      <SkeletonRow width="55%" />
      <SkeletonRow width="63%" />
    </ul>
  </div>
);

// ─── Pill label ───────────────────────────────────────────────────────────────

function pillLabel(remaining, loading, total) {
  if (loading) return '…';
  if (remaining === 0) return total > 0 ? 'All done' : '0 tasks';
  return `${remaining} task${remaining === 1 ? '' : 's'}`;
}

// ─── Main export ─────────────────────────────────────────────────────────────

export const TasksPanel = ({ tasks, loading, gtasksConnected, hasAttempted, add, toggle, edit, remove, reload, centerOnDark = true }) => {
  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const panelRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Hide entirely once we know the user isn't connected: no CTA flash
  if (hasAttempted && !gtasksConnected) return null;

  const handleRefresh = async () => {
    setRefreshing(true);
    await reload();
    setTimeout(() => setRefreshing(false), 500);
  };

  const pending = tasks.filter(tt => !tt.completed);
  const completed = tasks.filter(tt => tt.completed);
  const remaining = pending.length;
  const allDone = !loading && gtasksConnected && pending.length === 0 && completed.length > 0;

  return (
    <div ref={panelRef} style={{ position: 'relative', display: 'inline-block' }}>
      <style>{CHECKBOX_CSS}</style>

      {/* ── Expanded panel ───────────────────────────────────────────── */}
      {open && (!hasAttempted || loading) && <SkeletonPanel />}
      {open && hasAttempted && !loading && (
        <div
          className="um-sheet"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 10px)',
            right: 0,
            width: 300,
            maxHeight: 440,
            borderRadius: 14,
            ...FM_FLOAT_SURFACE,
            border: OUTER_BORDER,
            boxShadow: FM_CARD_SHADOW,
            display: 'flex',
            flexDirection: 'column',
            animation: 'panelCardIn 0.22s cubic-bezier(0.16,1,0.3,1) both',
            overflow: 'hidden',
          }}
        >
          {/* ── Header ── */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '11px 12px 10px',
              borderBottom: SECTION_BORDER,
            }}
          >
            <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: DIM }}>
              Tasks
            </span>

            {gtasksConnected && !loading && tasks.length > 0 && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '1px 7px',
                  borderRadius: 99,
                  background: remaining > 0 ? FM_SURFACE : FM_SUCCESS_BG,
                  color: remaining > 0 ? MED : FM_SUCCESS,
                  letterSpacing: '0.02em',
                }}
              >
                {remaining > 0 ? `${remaining} left` : 'All done'}
              </span>
            )}

            {/* Refresh: only when connected */}
            {gtasksConnected && (
              <Button variant="bare"
                type="button"
                className="fm-ghost-btn"
                style={{ '--fm-dim': DIM, '--fm-med': MED }}
                onClick={handleRefresh}
                aria-label="Refresh tasks"
                disabled={refreshing || loading}
              >
                <IconRefresh spinning={refreshing || loading} />
              </Button>
            )}

            {/* Info / settings: removed from header; accessible via FocusMode Settings */}

            <Button variant="bare"
              type="button"
              className="fm-ghost-btn"
              style={{ '--fm-dim': DIM, '--fm-med': MED }}
              onClick={() => setOpen(false)}
              aria-label="Close tasks"
            >
              <CloseIcon />
            </Button>
          </div>

          {/* ── Body ── */}
          <>
            <ul style={{ flex: 1, overflowY: 'auto', margin: 0, padding: '4px 0', listStyle: 'none' }}>
              {loading && (
                <li><Bones tight label={TASKS_COPY.expanded.loading} /></li>
              )}

              {!loading && tasks.length === 0 && (
                <li style={{ padding: '24px 0', textAlign: 'center', color: DIM, fontSize: 12 }}>
                  No tasks yet: add one below.
                </li>
              )}

              {!loading && pending.map(task => (
                <TaskRow key={task.id} task={task} onToggle={toggle} onEdit={edit} onDelete={remove} />
              ))}

              {!loading && completed.length > 0 && (
                <>
                  <li aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px 4px', listStyle: 'none' }}>
                    <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.10em', textTransform: 'uppercase', color: DIM }}>
                      Completed
                    </span>
                    <div style={{ flex: 1, height: 1, background: FM_DIVIDER }} />
                    <span style={{ fontSize: 10, color: DIM, fontVariantNumeric: 'tabular-nums' }}>{completed.length}</span>
                  </li>
                  {completed.map(task => (
                    <TaskRow key={task.id} task={task} onToggle={toggle} onEdit={edit} onDelete={remove} />
                  ))}
                </>
              )}
            </ul>

            <AddTaskInput onAdd={add} centerOnDark={centerOnDark} />
          </>
        </div>
      )}

      {/* ── Collapsed pill ───────────────────────────────────────────── */}
      <Button variant="bare"
        onClick={() => setOpen(v => !v)}
        aria-label="Toggle tasks panel"
        aria-expanded={open}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '7px 13px',
          borderRadius: 999,
          ...FM_CARD_SURFACE,
          border: allDone
            ? `1px solid ${FM_SUCCESS_BORDER}`
            : `1px solid ${FM_CARD_BORDER}`,
          color: BRIGHT,
          fontSize: 12,
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: FM_PILL_SHADOW,
          transition: 'border-color 0.3s',
          whiteSpace: 'nowrap',
          letterSpacing: '0.01em',
        }}
      >
        {allDone ? (
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
            <circle cx="7" cy="7" r="6" fill={FM_SUCCESS_BG} stroke={FM_SUCCESS_BORDER} strokeWidth="1.2" />
            <path d="M4.5 7l2 2 3-3" stroke={FM_SUCCESS} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
            <circle cx="7" cy="7" r="6" stroke="rgb(var(--w-mono-rgb, 255 255 255) / 0.35)" strokeWidth="1.2" />
            <path d="M4.5 7l2 2 3-3" stroke={FM_INK_2} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}

        {(() => {
          if (!hasAttempted || loading) {
            return <span style={{ display: 'inline-block', width: 52, height: 10, borderRadius: 5, background: FM_TOGGLE_OFF_BG, verticalAlign: 'middle' }} />;
          }
          const pillColor = allDone ? FM_SUCCESS : MED;
          return <span style={{ color: pillColor }}>{pillLabel(remaining, false, tasks.length)}</span>;
        })()}

        <svg
          width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden="true"
          style={{
            opacity: 0.38,
            transform: open ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.2s ease',
            flexShrink: 0,
          }}
        >
          <path d="M2 3.5l3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Button>
    </div>
  );
};
