/**
 * CountdownPinChooser: which countdown shows it? Opens when an event, a task or
 * an occasion is pinned while there are two or more Countdown widgets. Each one
 * is a tile with what it shows now. Tapping the one that has it already unpins it.
 */
import { HourglassSplit, Pin, PinFill } from '../../icons';
import { Button } from '../../components/ui/Button';
import { DraftCard } from '../../components/ui/DraftCard';
import { FieldNote } from '../../components/ui/FieldNote';
import { DialogBody, DialogShell } from '../../components/ui/StepDialog';
import { COUNTDOWN_COPY } from './copy';

const COPY = COUNTDOWN_COPY.pin;

export function CountdownPinChooser({ chooser }) {
  const { entryTitle, options, onSelect, onClose } = chooser;

  return (
    <DialogShell
      icon={<PinFill size={15} color="var(--w-accent-fg)" />}
      title={COPY.title}
      subtitle={COPY.pick}
      onClose={onClose}
    >
      <DialogBody>
        {entryTitle ? <DraftCard icon={<HourglassSplit size={15} />} title={entryTitle} text={COPY.what} /> : null}
        <div className="um-choices" data-columns="2" role="group" aria-label={COPY.aria}>
          {options.map(({ id, name, face, current }) => (
            <Button key={id} variant="bare" className="um-choice" aria-pressed={current} onClick={() => onSelect(id)}>
              <span className="um-choice__icon" aria-hidden="true">
                {current ? <PinFill size={14} /> : <Pin size={14} />}
              </span>
              <span className="um-choice__text">
                <span className="w-row-title">{name}</span>
                <span className="w-row-meta um-choice__line">{current ? COPY.here : face ? COPY.now(face) : COPY.free}</span>
              </span>
            </Button>
          ))}
        </div>
        {options.some((o) => o.current) ? <FieldNote>{COPY.unpin}</FieldNote> : null}
      </DialogBody>
    </DialogShell>
  );
}
