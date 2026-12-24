/**
 * The bookmark form: a card that shows the bookmark as it will be, then the link,
 * the name and the icon. The same form is the widget's settings and the dialog
 * that adds one, from the empty card and from Quick access.
 */
import { useState } from 'react';
import { BookmarkStarFill } from '../../icons';
import { RefreshIcon } from '../../assets/svg/RefreshIcon';
import { DraftCard } from '../../components/ui/DraftCard';
import { FaviconIcon } from '../../components/ui/FaviconIcon';
import { FieldNote } from '../../components/ui/FieldNote';
import { IconButton } from '../../components/ui/IconButton';
import { IconTile } from '../../components/ui/IconTile';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { SettingsField } from '../../components/ui/SettingsSection';
import { DialogPages, StepDialog } from '../../components/ui/StepDialog';
import { faviconCache, getHostname } from '../../utilities/favicon';
import { shorthandFromUrl } from '../../utilities/index';
import { linkFrom } from '../../utilities/sanitize';
import { BOOKMARK_COPY as COPY } from './copy';

/** "https://github.com/" reads as "github.com", when that is still the same link. */
const shortLink = (url) => {
  const short = url.replace(/^https:\/\//, '').replace(/^([^/]+)\/$/, '$1');
  return linkFrom(short) === linkFrom(url) ? short : url;
};

/** The state and the fields of the form. `ready` is what would be saved or null. */
function useBookmarkForm({ url, name, iconMode: savedMode = 'favicon' }) {
  const [start] = useState(() => ({ link: shortLink(url ?? ''), name: name ?? '', iconMode: savedMode }));
  const [draft, setDraft] = useState(start);
  const [left, setLeft] = useState(false); // the link was typed and left: now it may be wrong
  const [asked, setAsked] = useState(0); // how often the icon was loaded again
  const set = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

  const link = linkFrom(draft.link);
  const host = link ? getHostname(link) : '';
  const suggested = link ? shorthandFromUrl(link) : '';
  const wrong = left && draft.link.trim() !== '' && !link;

  const fields = (
    <>
      <DraftCard
        icon={<BookmarkStarFill size={15} />}
        tile={link ? (
          <IconTile size="lg" {...(draft.iconMode === 'letter' ? { tone: 'solid', color: 'var(--w-accent)' } : { tone: 'favicon' })}>
            <FaviconIcon key={`${host}-${draft.iconMode}-${asked}`} url={link} size={20} iconMode={draft.iconMode} inTile />
          </IconTile>
        ) : null}
        title={draft.name.trim() || suggested || COPY.preview.title}
        text={host || COPY.preview.text}
        action={link && draft.iconMode === 'favicon' ? (
          <IconButton
            size="sm"
            label={COPY.icon.refresh}
            onClick={() => {
              faviconCache.delete(host);
              setAsked((n) => n + 1);
            }}
          >
            <RefreshIcon />
          </IconButton>
        ) : null}
      />
      <SettingsField label={COPY.link.label}>
        <Input
          pill
          inputMode="url"
          value={draft.link}
          placeholder={COPY.link.placeholder}
          aria-label={COPY.link.label}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? 'bm-link-note' : undefined}
          onChange={(e) => {
            setLeft(false);
            set({ link: e.target.value });
          }}
          onBlur={() => setLeft(true)}
        />
        {wrong ? <FieldNote id="bm-link-note" tone="error">{COPY.link.invalid}</FieldNote> : null}
      </SettingsField>
      <SettingsField label={COPY.name.label}>
        <Input
          pill
          value={draft.name}
          placeholder={suggested || COPY.name.placeholder}
          aria-label={COPY.name.label}
          onChange={(e) => set({ name: e.target.value })}
        />
      </SettingsField>
      <SettingsRows>
        <SettingsRow label={COPY.icon.label}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={COPY.icon.label}
            options={COPY.icon.options}
            value={draft.iconMode}
            onChange={(iconMode) => set({ iconMode })}
          />
        </SettingsRow>
      </SettingsRows>
    </>
  );

  return {
    fields,
    ready: link ? [link, draft.name.trim() || suggested, draft.iconMode] : null,
    dirty: JSON.stringify(draft) !== JSON.stringify(start),
  };
}

/** Inside the widget's settings dialog. */
export function BookmarkSettings({ onSave, ...bookmark }) {
  const { fields, ready } = useBookmarkForm(bookmark);
  const main = { label: COPY.dialog[bookmark.url ? 'edit' : 'add'].submit, valid: Boolean(ready), onSubmit: () => onSave(...ready) };
  return <DialogPages steps={[{ id: 'only', label: COPY.title, content: fields }]} main={main} steady />;
}

/** On its own: a new one or `words="keep"` for a site that is already there. */
export function BookmarkDialog({ words = 'add', onSave, onClose, ...bookmark }) {
  const { fields, ready, dirty } = useBookmarkForm(bookmark);
  return (
    <StepDialog
      {...COPY.dialog[words]}
      icon={<BookmarkStarFill size={15} color="var(--w-accent-fg)" />}
      valid={Boolean(ready)}
      dirty={dirty}
      steady
      onSubmit={() => onSave(...ready)}
      onClose={onClose}
    >
      {fields}
    </StepDialog>
  );
}
