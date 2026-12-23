import { useState, useEffect } from 'react';
import { PlusLg, PersonHeart } from '../../icons';
import { UnifiedAddDialog } from '../../components/ui/UnifiedAddDialog';
import { ListPanel, ListPanelRow } from '../../components/ui/ListPanel';
import { Button } from '../../components/ui/Button';
import {
  loadManualBirthdays,
  removeManualBirthday,
} from '../../utilities/googleContacts';
import { typeLabel, avatarColor, avatarLetter } from './utils';
import { IntegrationRow } from '../../components/ui/IntegrationRow';
import { OCCASIONS_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const SmAvatar = ({ name, photoUrl }) => {
  const { bg, fg } = avatarColor(name);
  const letter = avatarLetter(name);
  const [imgFailed, setImgFailed] = useState(false);

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className="w-8 h-8 rounded-full object-cover shrink-0"
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <div
      className="w-8 h-8 rounded-full flex items-center justify-center font-bold shrink-0 text-xs select-none"
      style={{ backgroundColor: bg, color: fg }}
    >
      {letter}
    </div>
  );
};

const SectionHeading = ({ children }) => (
  <p className="w-label mb-3">
    {children}
  </p>
);

// ─── Google Contacts section ──────────────────────────────────────────────────

const ContactsSection = () => (
  <IntegrationRow
    icon={<PersonHeart size={12} />}
    label={copy.google.label}
    description={copy.google.hint}
    privacyLabel={copy.google.privacyFact}
  />
);

// ─── Manual entries section ───────────────────────────────────────────────────

const ManualSection = ({ onManualChange }) => {
  const [manual, setManual] = useState(() => loadManualBirthdays());
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);

  // Re-read when the unified dialog adds/edits a manual occasion.
  useEffect(() => {
    const handler = () => {
      const updated = loadManualBirthdays();
      setManual(updated);
      onManualChange(updated);
    };
    globalThis.addEventListener('manual_birthdays_changed', handler);
    return () => globalThis.removeEventListener('manual_birthdays_changed', handler);
  }, [onManualChange]);

  const handleRemove = (id) => {
    removeManualBirthday(id);
    const updated = loadManualBirthdays();
    setManual(updated);
    onManualChange(updated);
  };

  return (
    <>
      {showModal && (
        <UnifiedAddDialog
          type="occasion"
          onClose={() => setShowModal(false)}
        />
      )}
      {editing && (
        <UnifiedAddDialog
          type="occasion"
          initial={editing}
          onClose={() => setEditing(null)}
        />
      )}

      <div>
        <div className="flex items-center justify-between mb-3">
          <SectionHeading>{copy.own.title}</SectionHeading>
          <Button variant="primary" size="sm" onClick={() => setShowModal(true)}>
            <PlusLg size={11} />
            {copy.add}
          </Button>
        </div>

        {/* Existing entries */}
        {manual.length > 0 && (
          <ListPanel
            items={manual}
            className="mb-4"
            renderItem={(e) => {
              const monthShort = copy.months.find(m => m.value === e.month)?.short ?? '';
              return (
                <ListPanelRow
                  key={e.id}
                  avatar={<SmAvatar name={e.name} photoUrl={e.photoUrl} />}
                  title={e.name}
                  meta={[
                    { text: typeLabel(e.type) },
                    { text: `${monthShort} ${e.day}` },
                  ]}
                  onEdit={() => setEditing(e)}
                  onDelete={() => handleRemove(e.id)}
                  deleteLabel={copy.remove(e.name)}
                />
              );
            }}
          />
        )}

        {/* Empty hint */}
        {manual.length === 0 && (
          <p className="text-xs leading-relaxed" style={{ color: 'var(--w-ink-4)' }}>
            {copy.own.empty}
          </p>
        )}
      </div>
    </>
  );
};

// ─── Exported settings component ─────────────────────────────────────────────

export const OccasionsSettings = ({ onManualChange }) => (
  <DialogBody>
    <ContactsSection />
    <div style={{ height: 1, background: 'var(--card-border)' }} />
    <ManualSection onManualChange={onManualChange} />
  </DialogBody>
);

