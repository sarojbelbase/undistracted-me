import { Pin, PinFill } from '../../icons';
import { Modal } from '../../components/ui/Modal';
import { AddDialogHeader } from '../../components/ui/AddDialogHeader';
import { Button } from '../../components/ui/Button';

/**
 * CountdownPinChooser: the "which countdown face?" dialog opened when an event
 * is pinned from the Events widgets while 2+ countdown widgets exist. Lists
 * each countdown instance ("Countdown", "Countdown 2", ...) with its current
 * face as a hint, and marks the one this entry is already pinned to with a
 * filled accent pin. Selecting the already-pinned countdown clears the pin;
 * selecting any other re-pins.
 *
 * Uses the shared AddDialogHeader + Modal chrome (any dialog that re-targets a
 * thing must use it), matching the Pocket/Event/Stock dialog pattern.
 */
export function CountdownPinChooser({ chooser }) {
  const { entryTitle, options, onSelect, onClose } = chooser;

  return (
    <Modal onClose={onClose} style={{ width: 320 }} ariaLabel="Pin to countdown">
      <AddDialogHeader
        icon={<PinFill size={14} style={{ color: 'var(--w-accent-fg)' }} />}
        title="Pin to countdown"
        subtitle={entryTitle ? `Choose a countdown face for "${entryTitle}".` : 'Choose a countdown face.'}
        onClose={onClose}
      />

      <div className="flex flex-col gap-0.5 px-3 py-2">
        {options.map((opt) => (
          <Button variant="bare"
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            className="flex items-center gap-2.5 w-full text-left rounded-lg px-2.5 py-2 transition-colors hover:bg-[var(--w-surface-2)]"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
          >
            <span className="flex-1 min-w-0">
              <span
                className="block text-[13px] font-semibold leading-snug truncate"
                style={{ color: 'var(--w-ink-1)' }}
              >
                {opt.name}
              </span>
              {opt.face ? (
                <span
                  className="block text-[11px] leading-snug truncate"
                  style={{ color: 'var(--w-ink-5)' }}
                >
                  {opt.face}
                </span>
              ) : null}
            </span>
            {opt.current ? (
              <PinFill size={13} aria-label="Currently pinned" style={{ color: 'var(--w-accent)' }} />
            ) : (
              <Pin size={13} aria-hidden="true" style={{ color: 'var(--w-ink-5)' }} />
            )}
          </Button>
        ))}
      </div>
    </Modal>
  );
}
