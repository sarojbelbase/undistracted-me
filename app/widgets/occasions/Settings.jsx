/**
 * Occasions settings: where the people come from. Google Contacts is one row, the
 * people you added are a short list you can page through, in the order of the
 * calendar. What is coming up next is on the card and not said again here.
 */
import { useState } from 'react';
import { ChevronLeft, ChevronRight, PersonHeart, PlusLg, Trash3Fill } from '../../icons';
import { AccountRow } from '../../components/ui/AccountRow';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { SettingsSection } from '../../components/ui/SettingsSection';
import { DialogBody } from '../../components/ui/StepDialog';
import { UnifiedAddDialog } from '../../components/ui/UnifiedAddDialog';
import { Avatar } from './Avatar';
import { OCCASIONS_COPY as COPY } from './copy';
import { removeOwn, useOwnOccasions } from './useOwnOccasions';
import { dayLabel, occasionTitle } from './utils';

const PAGE = 4; // rows that fit the dialog

const byDate = (a, b) => a.month - b.month || a.day - b.day;

export const OccasionsSettings = () => {
  const own = useOwnOccasions();
  const [page, setPage] = useState(0);
  const [dialog, setDialog] = useState(null); // {} adds, { initial } edits

  const pages = Math.max(1, Math.ceil(own.length / PAGE));
  const at = Math.min(page, pages - 1); // the last page may have been emptied
  const shown = [...own].sort(byDate).slice(at * PAGE, (at + 1) * PAGE);

  return (
    <DialogBody>
      <AccountRow icon={<PersonHeart size={12} />} label={COPY.google.label} hint={COPY.google.hint} />

      <SettingsSection
        title={COPY.own.title}
        action={(
          <>
            {pages > 1 ? (
              <span className="occ-pager">
                <IconButton size="sm" label={COPY.own.previous} disabled={at === 0} onClick={() => setPage(at - 1)}>
                  <ChevronLeft size={12} />
                </IconButton>
                <span className="w-caption">{COPY.own.page(at + 1, pages)}</span>
                <IconButton size="sm" label={COPY.own.next} disabled={at === pages - 1} onClick={() => setPage(at + 1)}>
                  <ChevronRight size={12} />
                </IconButton>
              </span>
            ) : null}
            <Button variant="ghost" size="sm" aria-label={COPY.addAria} onClick={() => setDialog({})}>
              <PlusLg size={10} aria-hidden="true" />
              {COPY.add}
            </Button>
          </>
        )}
      >
        {own.length === 0 ? (
          <p className="w-caption m-0">{COPY.own.empty}</p>
        ) : (
          <ul className="occ-own" aria-label={COPY.own.title} data-pages={pages > 1 || undefined}>
            {shown.map((entry) => {
              const title = occasionTitle(entry);
              return (
                <li key={entry.id}>
                  <Button variant="bare" className="occ-own__open" aria-label={COPY.edit(title)} onClick={() => setDialog({ initial: entry })}>
                    <Avatar name={entry.name} photoUrl={entry.photoUrl} size={28} />
                    <span className="w-row-title occ-own__name">{title}</span>
                    <span className="w-row-meta occ-own__day">{dayLabel(entry)}</span>
                  </Button>
                  <IconButton size="sm" className="um-icon-btn--danger" label={COPY.remove(title)} onClick={() => removeOwn(entry)}>
                    <Trash3Fill size={12} />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}
      </SettingsSection>

      {dialog ? <UnifiedAddDialog type="occasion" {...dialog} onClose={() => setDialog(null)} /> : null}
    </DialogBody>
  );
};
