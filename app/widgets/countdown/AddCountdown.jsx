/** A countdown in the add dialog (components/ui/UnifiedAddDialog.jsx): its fields and what they are stored as. */
import { HourglassSplit } from '../../icons';
import { DraftCard } from '../../components/ui/DraftCard';
import { FieldNote } from '../../components/ui/FieldNote';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { SettingsField } from '../../components/ui/SettingsSection';
import { makeUid } from '../../utilities';
import { COUNTDOWN_COPY } from './copy';
import { REPEAT_OPTIONS, modeOf, getNextOccurrence, spanTo } from './utils';

const COPY = COUNTDOWN_COPY.form;

const asCountdown = ({ date, time, repeat }) => ({ targetDate: date, targetTime: time, repeat });

/** "Counts down, 12 days to go" or up when the date has passed. */
function summary(draft) {
  if (!draft.date) return COPY.when.hint;
  const cd = asCountdown(draft);
  const up = modeOf(cd) === 'since';
  const span = spanTo(up ? new Date(`${draft.date}T${draft.time || '00:00'}`) : getNextOccurrence(cd));
  return up ? COPY.when.behind(span) : COPY.when.ahead(span);
}

export const countdownForm = {
  Icon: HourglassSplit,
  copy: COPY,

  draft: (cd, initialDate) => ({
    title: cd?.title ?? '',
    date: cd?.targetDate ?? initialDate ?? '',
    time: cd?.targetTime ?? '',
    repeat: cd?.repeat ?? 'none',
  }),

  titleWant: 'datetime',
  dateKeys: ['date', 'time'],
  fromTitle: (found, draft) => ({ date: found.dated || !draft.date ? found.date : draft.date, time: found.time || draft.time }),

  ready: (draft) => Boolean(draft.date),

  When: ({ draft, set }) => (
    <SettingsField label={COPY.when.label}>
      <SegmentedDateTime
        ariaLabel={COPY.when.aria}
        date={draft.date}
        time={draft.time}
        onDateChange={(date) => set({ date })}
        onTimeChange={(time) => set({ time })}
      />
      <FieldNote>{summary(draft)}</FieldNote>
    </SettingsField>
  ),

  details: {
    label: COPY.repeat.label,
    Content: ({ draft, set }) => (
      <>
        <DraftCard icon={<HourglassSplit size={14} />} title={draft.title.trim()} text={summary(draft)} />
        <SettingsField label={COPY.repeat.label}>
          <SegmentedControl
            size="md"
            ariaLabel={COPY.repeat.label}
            options={REPEAT_OPTIONS}
            value={draft.repeat}
            onChange={(repeat) => set({ repeat })}
          />
          {draft.repeat !== 'none' ? <FieldNote>{COPY.repeat.again}</FieldNote> : null}
          {modeOf(asCountdown(draft)) === 'since' ? <FieldNote>{COPY.repeat.passed}</FieldNote> : null}
        </SettingsField>
      </>
    ),
  },

  toItem: (draft, initial) => ({
    id: initial?.id ?? makeUid('cd'),
    title: draft.title.trim(),
    ...asCountdown(draft),
    mode: modeOf(asCountdown(draft)),
  }),
};
