import { useState, useRef, useMemo, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { CalendarEvent, Clock, ChevronLeft, ChevronRight } from '../../icons';
import { useSettingsStore } from '../../store';
import { TypedDateInput } from './TypedDateInput';

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_ABBR = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const daysInMonth = (y, m) => new Date(y, m, 0).getDate();

const makeSegColor = (isActive, hasValue) => {
  if (isActive) return 'var(--w-accent)';
  return hasValue ? 'var(--w-ink-1)' : 'var(--w-ink-5)';
};

const makeSegStyle = (isActive, hasValue, minW) => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  borderRadius: '6px', padding: '2px 5px', minWidth: minW,
  background: isActive ? 'color-mix(in srgb, var(--w-accent) 13%, transparent)' : 'transparent',
  color: makeSegColor(isActive, hasValue),
  fontWeight: 600, fontSize: '12px', cursor: 'pointer',
  outline: 'none', border: 'none',
  transition: 'background 0.1s, color 0.1s', userSelect: 'none', WebkitUserSelect: 'none',
  flexShrink: 0,
});

const VSep = ({ isGlass, isDark }) => {
  let sepBg;
  if (isGlass) {
    sepBg = isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)';
  } else {
    sepBg = 'var(--card-border)';
  }
  return <div style={{ width: '1px', background: sepBg, alignSelf: 'stretch', margin: '8px 5px', flexShrink: 0 }} />;
};

const Slash = () => (
  <span style={{ color: 'var(--w-ink-6)', fontSize: '11px', userSelect: 'none', padding: '0 1px', lineHeight: 1, flexShrink: 0 }}>/</span>
);
const Colon = () => (
  <span style={{ color: 'var(--w-ink-5)', fontSize: '13px', fontWeight: 700, lineHeight: 1, userSelect: 'none', padding: '0 1px', flexShrink: 0 }}>:</span>
);

const makeDayStyle = (isSel, isTod, isEmpty) => {
  const base = {
    width: '28px', height: '28px', borderRadius: '7px',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: '11px', fontWeight: isSel || isTod ? 700 : 400,
    border: 'none', margin: '0 auto', outline: 'none',
    transition: 'background 0.1s, color 0.1s',
    cursor: isEmpty ? 'default' : 'pointer',
  };
  if (isEmpty) return { ...base, background: 'transparent', color: 'transparent', pointerEvents: 'none' };
  if (isSel) return { ...base, background: 'var(--w-accent)', color: 'var(--w-accent-fg)' };
  if (isTod) return { ...base, background: 'transparent', color: 'var(--w-accent)', boxShadow: 'inset 0 0 0 1.5px var(--w-accent)' };
  return { ...base, background: 'transparent', color: 'var(--w-ink-2)' };
};

const NAV_BTN = {
  background: 'transparent', border: 'none', cursor: 'pointer',
  color: 'var(--w-ink-4)', borderRadius: '6px', padding: '3px 6px',
  display: 'flex', alignItems: 'center', transition: 'color 0.1s',
};

const makePickerItemStyle = (isSel) => ({
  width: '100%', padding: '5px 0', borderRadius: '7px',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  fontSize: '11px', fontWeight: isSel ? 700 : 400,
  border: 'none', outline: 'none', cursor: 'pointer',
  background: isSel ? 'var(--w-accent)' : 'transparent',
  color: isSel ? 'var(--w-accent-fg)' : 'var(--w-ink-2)',
  transition: 'background 0.1s, color 0.1s',
});

const makeAmPmStyle = (isSel) => ({
  flex: 1, padding: '5px 0', borderRadius: '7px',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  fontSize: '11px', fontWeight: 700, border: 'none', outline: 'none', cursor: 'pointer',
  background: isSel ? 'var(--w-accent)' : 'transparent',
  color: isSel ? 'var(--w-accent-fg)' : 'var(--w-ink-4)',
  transition: 'background 0.1s, color 0.1s',
});

/** Below the field, or above it when only there is room. */
const placeOf = (anchor, width, height) => {
  const r = anchor.getBoundingClientRect();
  const above = r.bottom + 6 + height > window.innerHeight && r.top - 6 - height >= 0;
  return { top: above ? r.top - 6 - height : r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) };
};

const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const HOURS_24 = Array.from({ length: 24 }, (_, h) => h);
const MINUTES_COARSE = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

const TimePopover = ({ anchorEl, is24, hour, minute, ampm, tab, onSetHour, onSetMinute, onSetAmPm, onTabChange, onClose, onCancel, typed }) => {
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const themeMode = useSettingsStore((s) => s.mode);
  const isGlass = cardStyle === 'glass';
  const isDark = themeMode === 'dark' || (themeMode === 'auto' && document.documentElement.dataset.mode === 'dark');
  let popBg, popBorder, trackBg;
  if (isGlass) {
    popBg = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.55)';
    popBorder = '1px solid var(--w-divider)';
    trackBg = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.35)';
  } else {
    popBg = 'var(--modal-bg)';
    popBorder = '1px solid var(--card-border)';
    trackBg = 'var(--panel-bg)';
  }
  const popBlur = isGlass ? 'blur(20px) saturate(180%)' : undefined;
  const [pos, setPos] = useState(null);

  useEffect(() => {
    const update = () => {
      if (anchorEl) setPos(placeOf(anchorEl, 188, 260));
    };
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update, true); window.removeEventListener('resize', update); };
  }, [anchorEl]);

  // Capture phase, so Escape closes this picker and not the dialog around it.
  // Bound with the paint, as in ActionMenu.
  useLayoutEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onCancel();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [onCancel]);

  const TAB_BTN = (active) => ({
    flex: 1, padding: '4px 0', fontSize: '11px', fontWeight: 600,
    border: 'none', borderRadius: '7px', cursor: 'pointer',
    background: active ? 'color-mix(in srgb, var(--w-accent) 15%, transparent)' : 'transparent',
    color: active ? 'var(--w-accent)' : 'var(--w-ink-4)',
    transition: 'background 0.1s, color 0.1s',
  });

  const allHours = is24 && tab === 'hour';
  let items = MINUTES_COARSE;
  if (tab === 'hour') items = is24 ? HOURS_24 : HOURS;
  const curSelMinute = MINUTES_COARSE.includes(minute) ? minute : null;
  const curSel = tab === 'hour' ? hour : curSelMinute;

  if (!pos) return null;

  return createPortal(
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 299 }} onClick={onClose} aria-hidden="true" />
      <div style={{
        position: 'fixed', top: pos.top, left: pos.left, zIndex: 300,
        background: popBg, border: popBorder,
        backdropFilter: popBlur, WebkitBackdropFilter: popBlur,
        borderRadius: '14px', padding: '10px', width: '188px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.35), 0 2px 8px rgba(0,0,0,0.15)',
      }}>
        {typed}
        <div style={{ display: 'flex', gap: '4px', marginBottom: '8px' }}>
          <button type="button" style={TAB_BTN(tab === 'hour')} onClick={() => onTabChange('hour')}>Hour</button>
          <button type="button" style={TAB_BTN(tab === 'minute')} onClick={() => onTabChange('minute')}>Minute</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${allHours ? 6 : 4}, 1fr)`, gap: '2px', marginBottom: is24 ? 0 : '8px' }}>
          {items.map(v => (
            <button key={v} type="button"
              onClick={() => { if (tab === 'hour') onSetHour(v); else onSetMinute(v); }}
              style={makePickerItemStyle(curSel === v)}
            >{tab === 'hour' && !is24 ? v : String(v).padStart(2, '0')}</button>
          ))}
        </div>
        {!is24 && (
          <div style={{ display: 'flex', gap: '4px', padding: '2px', background: trackBg, borderRadius: '8px' }}>
            <button type="button" style={makeAmPmStyle(ampm === 'AM')} onClick={() => onSetAmPm('AM')}>AM</button>
            <button type="button" style={makeAmPmStyle(ampm === 'PM')} onClick={() => onSetAmPm('PM')}>PM</button>
          </div>
        )}
      </div>
    </>,
    document.body
  );
};

/** The year a day without one is stored under. A leap year, so Feb 29 is there. */
export const NO_YEAR = 2000;

const CalendarPopover = ({ anchorEl, navYear, navMonth, selYear, selMonth, selDay, yearless, onSelectDay, onNavMonth, onClose, onCancel, typed }) => {
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const mode = useSettingsStore((s) => s.mode);
  const isGlass = cardStyle === 'glass';
  const isDark = mode === 'dark' || (mode === 'auto' && document.documentElement.dataset.mode === 'dark');
  let popBg, popBorder;
  if (isGlass) {
    popBg = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.55)';
    popBorder = '1px solid var(--w-divider)';
  } else {
    popBg = 'var(--modal-bg)';
    popBorder = '1px solid var(--card-border)';
  }
  const popBlur = isGlass ? 'blur(20px) saturate(180%)' : undefined;
  const [pos, setPos] = useState(null);

  useEffect(() => {
    const update = () => {
      if (anchorEl) setPos(placeOf(anchorEl, 228, 320));
    };
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update, true); window.removeEventListener('resize', update); };
  }, [anchorEl]);

  // Capture phase, so Escape closes this picker and not the dialog around it.
  // Bound with the paint, as in ActionMenu.
  useLayoutEffect(() => {
    const handler = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onCancel();
    };
    document.addEventListener('keydown', handler, true);
    return () => document.removeEventListener('keydown', handler, true);
  }, [onCancel]);

  // Without a year there is no weekday to line the days up with.
  const firstDow = yearless ? 0 : new Date(navYear, navMonth - 1, 1).getDay();
  const totalDays = daysInMonth(navYear, navMonth);
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(0);
  for (let d = 1; d <= totalDays; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(0);

  const today = new Date();
  const todayY = yearless ? navYear : today.getFullYear();
  const todayM = today.getMonth() + 1;
  const todayD = today.getDate();

  if (!pos) return null;

  return createPortal(
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 299 }} onClick={onClose} aria-hidden="true" />
      <div style={{
        position: 'fixed', top: pos.top, left: pos.left, zIndex: 300,
        background: popBg, border: popBorder,
        backdropFilter: popBlur, WebkitBackdropFilter: popBlur,
        borderRadius: '14px', padding: '12px', width: '228px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.35), 0 2px 8px rgba(0,0,0,0.15)',
      }}>
        {typed}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <button type="button" style={NAV_BTN} onClick={() => onNavMonth(-1)} aria-label="Previous month"><ChevronLeft size={11} /></button>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--w-ink-1)' }}>{MONTH_ABBR[navMonth - 1]}{yearless ? '' : ` ${navYear}`}</span>
          <button type="button" style={NAV_BTN} onClick={() => onNavMonth(1)} aria-label="Next month"><ChevronRight size={11} /></button>
        </div>
        {yearless ? null : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: '4px' }}>
          {DAY_ABBR.map(d => (
            <div key={d} style={{ textAlign: 'center', fontSize: '9px', color: 'var(--w-ink-5)', fontWeight: 700, letterSpacing: '0.05em', padding: '2px 0' }}>{d}</div>
          ))}
        </div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '1px' }}>
          {cells.map((d, i) => {
            const isEmpty = d === 0;
            const isSel = !isEmpty && selYear === navYear && selMonth === navMonth && selDay === d;
            const isTod = !isEmpty && todayY === navYear && todayM === navMonth && todayD === d;
            return (
              <button key={isEmpty ? `empty-${i}` : `day-${d}`} type="button" disabled={isEmpty}
                onClick={() => { if (!isEmpty) onSelectDay(navYear, navMonth, d); }}
                style={makeDayStyle(isSel, isTod, isEmpty)}
                aria-label={isEmpty ? undefined : String(d)}
                aria-pressed={isSel || undefined}
              >{isEmpty ? null : d}</button>
            );
          })}
        </div>
      </div>
    </>,
    document.body
  );
};

export const SegmentedDateTime = ({
  mode = 'datetime', // 'date' | 'time' | 'datetime' | 'day' (a month and a day, stored in NO_YEAR)
  date = '',
  onDateChange,
  time = '',
  onTimeChange,
  ariaLabel, // names the field when "Date" or "Time" alone is not clear enough
  disabled = false,
  past = false, // a date written without a year is the last one, not the next
}) => {
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const themeMode = useSettingsStore((s) => s.mode);
  // The field reads and takes time the way the rest of the app shows it.
  const is24 = (useSettingsStore((s) => s.clockFormat) || '24h') === '24h';
  const isGlass = cardStyle === 'glass';
  const isDark = themeMode === 'dark' || (themeMode === 'auto' && document.documentElement.dataset.mode === 'dark');
  const wrapRef = useRef(null);
  // Segment buttons, so auto-advance can move keyboard focus and not just the
  // highlight. Without this, digits typed after an advance still reach the
  // previous segment's key handler (typing 01/20/2026 all landed on the month).
  const segRefs = useRef({});
  const focusSeg = useCallback((seg) => segRefs.current[seg]?.focus(), []);
  const segRef = (seg) => (el) => {
    segRefs.current[seg] = el;
  };
  const [active, setActive] = useState(null);
  const [buf, setBuf] = useState('');
  const [showCal, setShowCal] = useState(false);
  const [navYear, setNavYear] = useState(null);
  const [navMonth, setNavMonth] = useState(null);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [timeTab, setTimeTab] = useState('hour');
  const [seed, setSeed] = useState(''); // what typing on the field began a picker with
  // What was there when the picker opened: Escape and words that say nothing go back to it.
  const before = useRef({ date: '', time: '', changed: false });

  const yearless = mode === 'day';
  const showDate = mode === 'date' || mode === 'datetime' || yearless;
  const showTime = mode === 'time' || mode === 'datetime';

  // ── Parsed parts ────────────────────────────────────────────────────────────
  const dateParts = useMemo(() => {
    if (!date) return null;
    const [y, m, d] = date.split('-').map(Number);
    return { year: y, month: m, day: d };
  }, [date]);

  const timeParts = useMemo(() => {
    if (!time) return null;
    const [h, m] = time.split(':').map(Number);
    let hour12;
    if (h === 0) hour12 = 12;
    else if (h > 12) hour12 = h - 12;
    else hour12 = h;
    return { minute: m, hour24: h, hour12, ampm: h >= 12 ? 'PM' : 'AM' };
  }, [time]);

  const now = new Date();
  const dp = dateParts ?? { year: yearless ? NO_YEAR : now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  // Default an empty time to the *current* time (not a hardcoded 12:00 AM) so the
  // time picker popover highlights the current hour instead of always 12.
  const nowHour = now.getHours();
  const tp = timeParts ?? {
    hour24: nowHour,
    hour12: nowHour % 12 === 0 ? 12 : nowHour % 12,
    minute: now.getMinutes(),
    ampm: nowHour >= 12 ? 'PM' : 'AM',
  };
  const calNavYear = navYear ?? dp.year;
  const calNavMonth = navMonth ?? dp.month;

  // Move the active segment. Auto-advance also moves keyboard focus so the next
  // typed digits go to the segment the user is now editing. `focus: false` is
  // used by the segments' own onFocus handler to avoid a redundant focus call.
  const stepTo = (seg, { focus = true } = {}) => {
    setActive(seg);
    setBuf('');
    if (focus) focusSeg(seg);
  };
  const closeCal = useCallback(() => setShowCal(false), []);
  const closeTimePicker = useCallback(() => setShowTimePicker(false), []);

  const remember = (typed) => {
    before.current = { date, time, changed: false };
    setSeed(typed);
  };

  const openTimePicker = (seg, typed = '') => {
    remember(typed);
    setActive(seg); setBuf('');
    setTimeTab(seg === 'minute' ? 'minute' : 'hour');
    setShowCal(false);
    setShowTimePicker(true);
  };

  const openCal = (seg, typed = '') => {
    remember(typed);
    setActive(seg); setBuf('');
    setNavYear(dp.year); setNavMonth(dp.month);
    setShowTimePicker(false);
    setShowCal(true);
  };

  const handleNavMonth = (dir) => {
    const nextM = calNavMonth + dir;
    if (yearless) setNavMonth(((nextM + 11) % 12) + 1);
    else if (nextM < 1) { setNavYear(calNavYear - 1); setNavMonth(12); }
    else if (nextM > 12) { setNavYear(calNavYear + 1); setNavMonth(1); }
    else setNavMonth(nextM);
  };

  const handleSelectDay = (y, m, d) => {
    onDateChange?.(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    setShowCal(false);
  };

  // ── Written in words ─────────────────────────────────────────────────────────
  const restore = () => {
    if (!before.current.changed) return;
    before.current.changed = false;
    if (showDate) onDateChange?.(before.current.date);
    if (showTime) onTimeChange?.(before.current.time);
  };
  const apply = (found) => {
    // "5pm" alone leaves a day that is already there.
    if (showDate && (found.dated || !before.current.date)) {
      const next = yearless ? `${NO_YEAR}${found.date.slice(4)}` : found.date;
      const [y, m] = next.split('-').map(Number);
      setNavYear(y); setNavMonth(m);
      before.current.changed = true;
      onDateChange?.(next);
    }
    if (showTime && found.time) {
      before.current.changed = true;
      onTimeChange?.(found.time);
    }
  };
  // Back on the part it was opened from, so Tab goes on from there.
  const done = (close) => {
    close();
    focusSeg(active);
  };
  const cancelCal = () => { restore(); done(closeCal); };
  const cancelTime = () => { restore(); done(closeTimePicker); };
  const want = yearless ? 'day' : mode;
  const typedField = (close) => (
    <TypedDateInput want={want} seed={seed} clock24={is24} past={past} onRead={apply} onUnread={restore} onDone={() => done(close)} />
  );

  // ── Date emitters ────────────────────────────────────────────────────────────
  const goDate = (y, m, d) =>
    onDateChange?.(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

  const commitMonth = (m) => {
    const safe = Math.min(Math.max(m, 1), 12);
    goDate(dp.year, safe, Math.min(dp.day, daysInMonth(dp.year, safe)));
  };
  const commitDay = (d) =>
    goDate(dp.year, dp.month, Math.min(Math.max(d, 1), daysInMonth(dp.year, dp.month)));
  const commitYear = (y) => {
    const cy = Math.min(Math.max(y, 1900), 2100);
    goDate(cy, dp.month, Math.min(dp.day, daysInMonth(cy, dp.month)));
  };

  // ── Time emitters ────────────────────────────────────────────────────────────
  const flipAmPm = () => (tp.ampm === 'AM' ? 'PM' : 'AM');
  const emitTime = (h24, min) =>
    onTimeChange?.(`${String(h24).padStart(2, '0')}:${String(Math.min(59, Math.max(0, min))).padStart(2, '0')}`);
  const goTime = (h12, ampm, min) => emitTime((h12 % 12) + (ampm === 'PM' ? 12 : 0), min);
  const hourNow = is24 ? tp.hour24 : tp.hour12;
  const setHour = (h) => (is24 ? emitTime(h, tp.minute) : goTime(h, tp.ampm, tp.minute));
  const stepHour = (dir) => {
    if (is24) return setHour((tp.hour24 + dir + 24) % 24);
    return setHour(((tp.hour12 - 1 + dir + 12) % 12) + 1);
  };

  // ── Arrow up/down ────────────────────────────────────────────────────────────
  const handleUp = (seg) => {
    if (seg === 'month') { const nm = dp.month === 12 ? 1 : dp.month + 1; goDate(dp.year, nm, Math.min(dp.day, daysInMonth(dp.year, nm))); }
    else if (seg === 'day') commitDay(dp.day >= daysInMonth(dp.year, dp.month) ? 1 : dp.day + 1);
    else if (seg === 'year') commitYear(dp.year + 1);
    else if (seg === 'hour') stepHour(1);
    else if (seg === 'minute') emitTime(tp.hour24, (tp.minute + 1) % 60);
    else goTime(tp.hour12, flipAmPm(), tp.minute);
  };

  const handleDown = (seg) => {
    if (seg === 'month') { const nm = dp.month === 1 ? 12 : dp.month - 1; goDate(dp.year, nm, Math.min(dp.day, daysInMonth(dp.year, nm))); }
    else if (seg === 'day') commitDay(dp.day <= 1 ? daysInMonth(dp.year, dp.month) : dp.day - 1);
    else if (seg === 'year') commitYear(dp.year - 1);
    else if (seg === 'hour') stepHour(-1);
    else if (seg === 'minute') emitTime(tp.hour24, (tp.minute - 1 + 60) % 60);
    else goTime(tp.hour12, flipAmPm(), tp.minute);
  };

  // ── Digit handlers ───────────────────────────────────────────────────────────
  const handleMonthDigit = (nb) => {
    const m = Number.parseInt(nb, 10);
    setBuf(nb);
    if (nb.length === 2 || m > 1) { commitMonth(m); stepTo('day'); }
  };

  const handleDayDigit = (nb) => {
    const d = Number.parseInt(nb, 10);
    setBuf(nb);
    if (nb.length === 2 || d > 3) {
      commitDay(d);
      if (yearless) setBuf('');
      else stepTo('year');
    }
  };

  const handleYearDigit = (nb) => {
    setBuf(nb);
    if (nb.length === 4) {
      commitYear(Number.parseInt(nb, 10));
      setBuf('');
      if (showTime) stepTo('hour');
    }
  };

  const handleHourDigit = (nb) => {
    const h = Number.parseInt(nb, 10);
    setBuf(nb);
    // Wait for a second digit only while one could still follow: 1 on a
    // 12-hour clock, 1 or 2 on a 24-hour one.
    if (nb.length === 2 || h > (is24 ? 2 : 1)) {
      setHour(is24 ? Math.min(h, 23) : Math.min(Math.max(h, 1), 12));
      stepTo('minute');
    }
  };

  const handleMinuteDigit = (nb) => {
    const m = Number.parseInt(nb, 10);
    setBuf(nb);
    if (nb.length === 2 || m > 5) {
      emitTime(tp.hour24, Math.min(m, 59));
      if (is24) setBuf('');
      else stepTo('ampm');
    }
  };

  // ── Arrow left/right ─────────────────────────────────────────────────────────
  const handleRight = (seg) => {
    if (seg === 'month') {
      if (buf) commitMonth(Number.parseInt(buf, 10) || 1);
      stepTo('day');
    } else if (seg === 'day') {
      if (buf) commitDay(Number.parseInt(buf, 10) || 1);
      if (yearless) setBuf('');
      else stepTo('year');
    } else if (seg === 'year' && showTime) stepTo('hour');
    else if (seg === 'hour') stepTo('minute');
    else if (seg === 'minute' && !is24) stepTo('ampm');
  };

  const handleLeft = (seg) => {
    if (seg === 'ampm') stepTo('minute');
    else if (seg === 'minute') stepTo('hour');
    else if (seg === 'hour' && showDate) stepTo('year');
    else if (seg === 'year') stepTo('day');
    else if (seg === 'day') stepTo('month');
  };

  // ── Key handler ──────────────────────────────────────────────────────────────
  const handleDigit = (seg, nb) => {
    if (seg === 'month') handleMonthDigit(nb);
    else if (seg === 'day') handleDayDigit(nb);
    else if (seg === 'year') handleYearDigit(nb);
    else if (seg === 'hour') handleHourDigit(nb);
    else if (seg === 'minute') handleMinuteDigit(nb);
  };

  const onKey = (seg, e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); handleUp(seg); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); handleDown(seg); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); handleRight(seg); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); handleLeft(seg); }
    else if (seg === 'ampm' && /^[aApP]$/.test(e.key)) {
      e.preventDefault();
      goTime(tp.hour12, /^[aA]$/.test(e.key) ? 'AM' : 'PM', tp.minute);
    } else if (/^\d$/.test(e.key) && seg !== 'ampm') {
      e.preventDefault();
      handleDigit(seg, buf + e.key);
    } else if (/^\p{L}$/u.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // A letter starts writing it in words.
      e.preventDefault();
      openFor(seg, e.key);
    }
  };

  const openFor = (seg, typed) => {
    if (seg === 'hour' || seg === 'minute' || seg === 'ampm') openTimePicker(seg, typed);
    else openCal(seg, typed);
  };
  const onPaste = (e) => {
    const text = e.clipboardData?.getData('text')?.trim();
    if (!text) return;
    e.preventDefault();
    openFor(active ?? (showDate ? 'month' : 'hour'), text);
  };

  // ── Display values ───────────────────────────────────────────────────────────
  const isFocused = active !== null;
  const hasDate = dateParts !== null;
  const hasTime = timeParts !== null;

  const dispMonth = () => {
    if (active === 'month' && buf) {
      const idx = Number.parseInt(buf, 10) - 1;
      return (idx >= 0 && idx < 12) ? MONTH_ABBR[idx] : buf;
    }
    return hasDate ? MONTH_ABBR[dateParts.month - 1] : 'MM';
  };

  const dispDay = () => {
    if (active === 'day' && buf) return buf.padStart(2, '0');
    return hasDate ? String(dateParts.day).padStart(2, '0') : 'DD';
  };

  const dispYear = () => {
    if (active === 'year' && buf) return buf;
    return hasDate ? String(dateParts.year) : 'YYYY';
  };

  const dispHour = () => {
    if (active === 'hour' && buf) return buf;
    return hasTime ? String(hourNow).padStart(2, '0') : 'HH';
  };

  const dispMin = () => {
    if (active === 'minute' && buf) return buf;
    return hasTime ? String(timeParts.minute).padStart(2, '0') : 'MM';
  };

  let legendLabel;
  if (mode === 'date' || yearless) legendLabel = 'Date';
  else if (mode === 'time') legendLabel = 'Time';
  else legendLabel = 'Date and Time';

  let borderVal;
  if (isFocused || showCal || showTimePicker) {
    borderVal = '1px solid color-mix(in srgb, var(--w-accent) 35%, transparent)';
  } else if (isGlass) {
    borderVal = '1px solid var(--w-divider)';
  } else {
    borderVal = '1px solid var(--card-border)';
  }

  let fieldsetBg;
  if (isGlass) {
    fieldsetBg = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.45)';
  } else {
    fieldsetBg = 'var(--panel-bg)';
  }

  return (
    <>
      <fieldset
        aria-label={ariaLabel ?? legendLabel}
        disabled={disabled}
        ref={wrapRef}
        data-grain
        onPaste={onPaste}
        onBlur={(e) => { if (!wrapRef.current?.contains(e.relatedTarget)) { setActive(null); setBuf(''); } }}
        style={{
          display: 'flex', alignItems: 'center', gap: '2px',
          width: showDate ? '100%' : 'fit-content',
          maxWidth: '100%',
          boxSizing: 'border-box',
          borderRadius: '12px', padding: '0 10px', height: '36px',
          backgroundColor: fieldsetBg,
          border: borderVal,
          transition: 'border-color 0.15s', margin: 0,
          overflow: 'hidden',
          opacity: disabled ? 0.5 : undefined,
        }}
      >
        {/* Date portion: animates in/out via max-width */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0,
          overflow: 'hidden',
          maxWidth: showDate ? '220px' : '0px',
          opacity: showDate ? 1 : 0,
          // Hidden for real in time mode, or Tab would stop on three unseen buttons.
          visibility: showDate ? 'visible' : 'hidden',
          transition: 'max-width 0.28s ease-in-out, opacity 0.2s ease-in-out, visibility 0.28s',
        }}>
          <CalendarEvent size={12} style={{ color: 'var(--w-ink-5)', flexShrink: 0, marginRight: '3px' }} />
          <button type="button" ref={segRef('month')} style={makeSegStyle(active === 'month', hasDate, '30px')} onFocus={() => stepTo('month', { focus: false })} onKeyDown={(e) => onKey('month', e)} onClick={() => openCal('month')}>{dispMonth()}</button>
          <Slash />
          <button type="button" ref={segRef('day')} style={makeSegStyle(active === 'day', hasDate, '30px')} onFocus={() => stepTo('day', { focus: false })} onKeyDown={(e) => onKey('day', e)} onClick={() => openCal('day')}>{dispDay()}</button>
          {yearless ? null : <Slash />}
          {yearless ? null : <button type="button" ref={segRef('year')} style={makeSegStyle(active === 'year', hasDate, '42px')} onFocus={() => stepTo('year', { focus: false })} onKeyDown={(e) => onKey('year', e)} onClick={() => openCal('year')}>{dispYear()}</button>}
        </div>

        {/* Separator between date and time: animates with date */}
        {showTime && (
          <div style={{
            display: 'flex', flexShrink: 0, overflow: 'hidden',
            maxWidth: showDate ? '20px' : '0px',
            transition: 'max-width 0.28s ease-in-out',
          }}>
            <VSep isGlass={isGlass} isDark={isDark} />
          </div>
        )}

        {showTime && (
          <>
            {/* Clock icon: only for time-only mode, fades out when date appears */}
            <div style={{
              display: 'flex', alignItems: 'center', flexShrink: 0, overflow: 'hidden',
              maxWidth: showDate ? '0px' : '20px',
              opacity: showDate ? 0 : 1,
              transition: 'max-width 0.28s ease-in-out, opacity 0.2s ease-in-out',
            }}>
              <Clock size={12} style={{ color: 'var(--w-ink-4)', flexShrink: 0, marginRight: '4px' }} />
            </div>
            <button type="button" ref={segRef('hour')} style={makeSegStyle(active === 'hour', hasTime, '26px')} onFocus={() => stepTo('hour', { focus: false })} onKeyDown={(e) => onKey('hour', e)} onClick={() => openTimePicker('hour')}>{dispHour()}</button>
            <Colon />
            <button type="button" ref={segRef('minute')} style={makeSegStyle(active === 'minute', hasTime, '26px')} onFocus={() => stepTo('minute', { focus: false })} onKeyDown={(e) => onKey('minute', e)} onClick={() => openTimePicker('minute')}>{dispMin()}</button>
            {!is24 && (
              <>
                <VSep isGlass={isGlass} isDark={isDark} />
                <button type="button" ref={segRef('ampm')} style={makeSegStyle(active === 'ampm', hasTime, '32px')} onFocus={() => stepTo('ampm', { focus: false })} onKeyDown={(e) => onKey('ampm', e)} onClick={() => openTimePicker('ampm')}>{hasTime ? timeParts.ampm : 'AM'}</button>
              </>
            )}
          </>
        )}
      </fieldset>

      {showCal && (
        <CalendarPopover
          anchorEl={wrapRef.current}
          navYear={calNavYear}
          navMonth={calNavMonth}
          selYear={dateParts?.year}
          selMonth={dateParts?.month}
          selDay={dateParts?.day}
          yearless={yearless}
          onSelectDay={handleSelectDay}
          onNavMonth={handleNavMonth}
          onClose={closeCal}
          onCancel={cancelCal}
          typed={typedField(closeCal)}
        />
      )}

      {showTimePicker && (
        <TimePopover
          anchorEl={wrapRef.current}
          is24={is24}
          hour={hourNow}
          minute={tp.minute}
          ampm={tp.ampm}
          tab={timeTab}
          onTabChange={setTimeTab}
          onSetHour={(h) => { setHour(h); setTimeTab('minute'); }}
          onSetMinute={(m) => { emitTime(tp.hour24, m); closeTimePicker(); }}
          onSetAmPm={(a) => { goTime(tp.hour12, a, tp.minute); closeTimePicker(); }}
          onClose={closeTimePicker}
          onCancel={cancelTime}
          typed={typedField(closeTimePicker)}
        />
      )}
    </>
  );
};
