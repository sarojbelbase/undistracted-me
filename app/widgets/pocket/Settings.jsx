import { Select } from '../../components/ui/Select';
import { DataTransfer } from '../../components/ui/DataTransfer';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { snackbar } from '../../components/ui/Snackbar';
import { usePocket } from './usePocket';
import { clearAll, exportJson, importJson, updatePrefs } from './pocketStore';
import { folderOptions, liveFolders, storageSize, totalCount, formatBytes } from './selectors';
import { POCKET_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';
import { Toggle } from '../../components/ui/Toggle';

/**
 * Settings: the Pocket settings body, rendered inside BaseSettingsModal (from
 * the ⋯ menu and the expanded header gear). All prefs live in pocket:meta
 * (chrome.storage.local) so the service worker can read them: not
 * useWidgetSettings. Changes apply right away.
 */
export function Settings() {
  const { items, folders, meta } = usePocket();
  const prefs = meta?.prefs || {};

  const set = (key, value) => updatePrefs({ [key]: value });
  const saved = totalCount(items);

  const download = (filename, text, type) => {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const doExport = () => download('pocket.json', exportJson(), 'application/json');

  const doSample = () => {
    const now = Date.now();
    const day = 86400000;
    const sample = {
      schema: 1,
      items: [
        {
          id: 'sample-link',
          kind: 'link',
          text: 'https://developer.mozilla.org',
          title: 'MDN Web Docs',
          host: 'developer.mozilla.org',
          sourceUrl: 'https://developer.mozilla.org',
          favicon: '',
          folderIds: [],
          createdAt: now - day,
          updatedAt: now - day,
          deletedAt: null,
        },
        {
          id: 'sample-note',
          kind: 'paragraph',
          text: 'An idea worth keeping: the best way to stay focused is to make distractions one tap further away.',
          title: '',
          host: 'example.com',
          sourceUrl: '',
          favicon: '',
          folderIds: [],
          createdAt: now - 2 * day,
          updatedAt: now - 2 * day,
          deletedAt: null,
        },
        {
          id: 'sample-code',
          kind: 'code',
          text: 'const focus = () => undistract();',
          title: '',
          host: '',
          sourceUrl: '',
          favicon: '',
          folderIds: [],
          createdAt: now - 3 * day,
          updatedAt: now - 3 * day,
          deletedAt: null,
        },
      ],
      folders: [],
      updatedAt: now,
    };
    download('sample_pocket.json', JSON.stringify(sample, null, 2), 'application/json');
  };

  const onImport = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importJson(reader.result);
      if (res.error) {
        snackbar(copy.error.format);
      } else {
        snackbar(copy.imported(res.added));
      }
    };
    reader.onerror = () => snackbar(copy.error.read);
    reader.readAsText(file);
  };

  return (
    <DialogBody>
      <SettingsRows>
        {liveFolders(folders).length ? (
          <SettingsRow label={copy.settings.folder.label} description={copy.settings.folder.description}>
            <Select
              value={prefs.defaultFolderId || ''}
              onChange={(v) => set('defaultFolderId', v || null)}
              ariaLabel={copy.settings.folder.label}
              options={folderOptions(folders, copy.settings.folder.none)}
            />
          </SettingsRow>
        ) : null}
        <SettingsRow label={copy.settings.wrap.label} description={copy.settings.wrap.description}>
          <Toggle checked={!!prefs.wrapCode} onChange={(v) => set('wrapCode', v)} ariaLabel={copy.settings.wrap.label} />
        </SettingsRow>
      </SettingsRows>

      <DataTransfer
        importLabel={copy.data.import}
        exportLabel={copy.data.export}
        accept="application/json,.json"
        onImport={onImport}
        onExport={doExport}
        sampleLabel={saved ? undefined : copy.data.example}
        onSample={doSample}
        clearLabel={saved ? copy.data.clear : undefined}
        onClear={() => clearAll()}
        caption={copy.data.size(saved, formatBytes(storageSize(items, folders)))}
      />
    </DialogBody>
  );
}
