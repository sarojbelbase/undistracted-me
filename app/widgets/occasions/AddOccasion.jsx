/** An occasion in the add dialog (components/ui/UnifiedAddDialog.jsx): its fields and what they are stored as. */
import { PersonHeart } from '../../icons';
import { FieldNote } from '../../components/ui/FieldNote';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { NO_YEAR, SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { SettingsField } from '../../components/ui/SettingsSection';
import { OCCASIONS_COPY } from './copy';
import { enrich } from './utils';

const COPY = OCCASIONS_COPY.form;

const TYPES = ['birthday', 'anniversary', 'other'].map((value) => ({ value, label: COPY.type[value] }));

const two = (n) => String(n).padStart(2, '0');

/** A date from the other kinds is a start: its year does not count here. */
const dayOf = ({ day, date }) => day || (date ? `${NO_YEAR}${date.slice(4)}` : '');

const monthAndDay = (draft) => {
  const [, month, day] = dayOf(draft).split('-').map(Number);
  return { month, day };
};

export const occasionForm = {
  Icon: PersonHeart,
  copy: COPY,
  nameCopy: (draft) => COPY.name[draft.type],

  draft: (occasion) => ({
    title: occasion?.name ?? '',
    type: occasion?.type ?? 'birthday',
    day: occasion ? `${NO_YEAR}-${two(occasion.month)}-${two(occasion.day)}` : '',
  }),

  titleWant: 'day',
  dateKeys: ['day'],
  fromTitle: (found) => ({ day: `${NO_YEAR}${found.date.slice(4)}` }),

  ready: (draft) => Boolean(dayOf(draft)),

  Lead: ({ draft, set }) => (
    <SegmentedControl
      size="md"
      ariaLabel={COPY.type.aria}
      options={TYPES}
      value={draft.type}
      onChange={(type) => set({ type })}
    />
  ),

  When: ({ draft, set }) => (
    <SettingsField label={COPY.when.label}>
      <SegmentedDateTime mode="day" date={dayOf(draft)} onDateChange={(day) => set({ day })} />
      <FieldNote>{dayOf(draft) ? COPY.when.next(enrich(monthAndDay(draft)).daysAway) : COPY.when.hint}</FieldNote>
    </SettingsField>
  ),

  toItem: (draft) => ({ name: draft.title.trim(), type: draft.type, ...monthAndDay(draft) }),
};
