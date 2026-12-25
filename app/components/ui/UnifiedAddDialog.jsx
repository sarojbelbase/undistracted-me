/**
 * UnifiedAddDialog: adds or edits an event, a countdown or an occasion.
 *
 * The entry point fixes the kind: the heading names it and there is no kind
 * picker. Each kind brings its own fields (AddEvent, AddCountdown, AddOccasion):
 *
 *   Icon, copy             - how it is shown
 *   nameCopy(draft)        - label and placeholder of the name, when they vary
 *   draft(item, date)      - the form's start, from a stored item or from nothing
 *   ready(draft)           - may it be saved, the name aside
 *   Lead                   - a choice above the name, optional
 *   When                   - the fields under the name
 *   details                - { label, Content, valid } of the optional second step
 *   toItem(draft, item)    - what is stored
 *   titleWant, dateKeys, fromTitle(found, draft)
 *                          - what a date written in the name fills (TitleWithDate.jsx)
 *
 * Props:
 *   type        - 'event' | 'countdown' | 'occasion'
 *   initial     - the stored item to edit
 *   initialDate - YYYY-MM-DD to start on
 *   onClose     - () => void
 *   onSaved     - (kind, item) => void, optional
 *
 * Saving writes to the shared stores and tells the widgets to read them again.
 */
import { useMemo, useState } from 'react';
import { useEvents } from '../../hooks/useEvents';
import { addManualBirthday, updateManualBirthday } from '../../utilities/googleContacts';
import { loadCustom, saveCustom } from '../../widgets/countdown/utils';
import { eventForm } from '../../widgets/events/AddEvent';
import { countdownForm } from '../../widgets/countdown/AddCountdown';
import { occasionForm } from '../../widgets/occasions/AddOccasion';
import { triggerSupportNudge } from '../../store/useSupportStore';
import { ADD_DIALOG } from '../../constants/copy';
import { KeepAsText, TitleInput, useTitleDate } from './TitleWithDate';
import { StepDialog } from './StepDialog';
import { isExtension } from '../../utilities/isExtension';
import { withoutSpans } from '../../utilities/typedDate';

const FORMS = { event: eventForm, countdown: countdownForm, occasion: occasionForm };

export const UnifiedAddDialog = ({ type, initial, initialDate, onClose, onSaved }) => {
  const form = FORMS[type];
  const start = useMemo(() => form.draft(initial, initialDate), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState(start);
  const [, addEvent, , updateEvent] = useEvents();

  // A date written in the name fills the fields under it.
  const read = useTitleDate(draft.title, { want: form.titleWant, initial: initial ? start.title : '' });
  const shown = read.found ? { ...draft, ...form.fromTitle(read.found, draft) } : draft;
  const final = read.found ? { ...shown, title: withoutSpans(shown.title, read.found.spans) } : shown;

  // A date picked by hand wins: the words leave the name, the rest of what they said stays.
  const set = (patch) => setDraft((prev) => {
    const found = form.dateKeys.some((key) => key in patch) ? read.of(prev.title) : null;
    if (!found) return { ...prev, ...patch };
    return { ...prev, ...form.fromTitle(found, prev), title: withoutSpans(prev.title, found.spans), ...patch };
  });
  const { copy, Lead, When, details } = form;
  const name = form.nameCopy?.(draft) ?? copy.name;

  const save = {
    event: (item) => {
      if (initial) updateEvent(initial.id, item);
      else addEvent(item);
    },

    occasion: (item) => {
      if (initial) updateManualBirthday(initial.id, item);
      else addManualBirthday(item.name, item.type, item.month, item.day);
      window.dispatchEvent(new Event('manual_birthdays_changed'));
    },

    countdown: (item) => {
      const list = loadCustom();
      saveCustom(initial ? list.map((c) => (c.id === item.id ? item : c)) : [...list, item]);
      // A twin with the same id among the events, so it shows there too.
      const twin = {
        title: item.title,
        startDate: item.targetDate,
        startTime: item.targetTime,
        endDate: item.targetDate,
        endTime: '',
      };
      if (initial) updateEvent(item.id, twin);
      else addEvent({ id: item.id, ...twin, _fromCountdown: true });
      window.dispatchEvent(new Event('countdown_events_changed'));
    },
  };

  const submit = () => {
    const item = form.toItem(final, initial);
    save[type](item);
    if (!initial) triggerSupportNudge(type);
    onSaved?.(type, initial ? { id: initial.id, ...item } : item);
    onClose();
  };

  const steps = [
    {
      id: 'what',
      label: ADD_DIALOG.first,
      valid: Boolean(draft.title.trim()),
      content: (
        <>
          {Lead ? <Lead draft={shown} set={set} /> : null}
          <div key="name" className="flex flex-col gap-1.5">
            <span className="um-title-read__top">
              <span className="w-label">{name.label}</span>
              <KeepAsText read={read} />
            </span>
            <TitleInput
              pill
              read={read}
              value={draft.title}
              placeholder={name.placeholder}
              aria-label={name.label}
              onChange={(title) => set({ title })}
            />
          </div>
          <When key={`when-${type}`} draft={shown} set={set} />
        </>
      ),
    },
    details && {
      id: 'details',
      label: details.label,
      valid: details.valid?.(final),
      content: <details.Content draft={final} set={set} />,
    },
  ].filter(Boolean);

  return (
    <StepDialog
      icon={<form.Icon size={15} color="var(--w-accent-fg)" />}
      title={initial ? copy.editTitle : copy.newTitle}
      subtitle={isExtension() ? copy.subtitle : copy.elsewhere ?? copy.subtitle}
      steps={steps}
      submit={initial ? ADD_DIALOG.save : copy.submit}
      onSubmit={submit}
      valid={Boolean(draft.title.trim()) && form.ready(shown)}
      anytime
      steady={Boolean(details)}
      dirty={JSON.stringify(draft) !== JSON.stringify(start)}
      onClose={onClose}
    />
  );
};
