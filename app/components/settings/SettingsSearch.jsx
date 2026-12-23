/**
 * Settings search: the field in the dialog header and the results that take the
 * place of the open tab.
 *
 * Keyboard: "/" or Cmd/Ctrl+F focuses the field, Up/Down move through the
 * results, Enter goes to the setting, Escape clears the query first and closes
 * Settings only when there is none. Focus stays in the field the whole time
 * (combobox with aria-activedescendant).
 *
 * The index is a separate chunk, fetched when the field is hovered, focused or
 * typed in. Until it is there the open tab simply stays.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, XLg } from '../../icons';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { IconButton } from '../ui/IconButton';
import { Input } from '../ui/Input';
import { shell } from './copy/shell';

const copy = shell.search;
const LIST_ID = 'settings-search-results';
const optionId = (i) => `settings-search-option-${i}`;

const IS_MAC = /Mac|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent ?? '');

const isTyping = (el) =>
  /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? '') || Boolean(el?.isContentEditable);

/** Is the dialog around `el` the one on top? A dialog stacked on it owns the keys. */
const isOnTop = (el) => {
  const dialogs = document.querySelectorAll('dialog[open]');
  return Boolean(el && dialogs[dialogs.length - 1]?.contains(el));
};

/**
 * Search state for the Settings dialog.
 *
 * `results` is null while there is nothing to show (no query, or the index is
 * still loading) and [] when nothing matches.
 *
 * @param {{ onPick: (entry: Object) => void }} options
 */
export function useSettingsSearch({ onPick }) {
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [match, setMatch] = useState(null);

  const preload = useCallback(() => {
    import('./searchIndex').then((m) => setMatch(() => m.searchSettings)).catch(() => {});
  }, []);

  const results = useMemo(
    () => (match && query.trim() ? match(query) : null),
    [match, query],
  );

  const change = (value) => {
    preload();
    setQuery(value);
    setActive(0);
  };
  const clear = useCallback(() => {
    setQuery('');
    setActive(0);
  }, []);
  const pick = (entry) => {
    clear();
    onPick(entry);
  };

  const onKeyDown = (e) => {
    if (!results?.length || e.isComposing || e.keyCode === 229) return;
    const last = results.length - 1;
    if (e.key === 'ArrowDown') setActive(active === last ? 0 : active + 1);
    else if (e.key === 'ArrowUp') setActive(active === 0 ? last : active - 1);
    else if (e.key === 'Enter') pick(results[active]);
    else return;
    e.preventDefault();
  };

  // The keys that work from anywhere in the dialog. Capture phase, so Escape can
  // clear the query before the Modal reads it as "close".
  useEffect(() => {
    const onKey = (e) => {
      const input = inputRef.current;
      if (e.isComposing || !isOnTop(input)) return;

      if (e.key === 'Escape') {
        // The field's own value, not the query this effect closed over: the
        // effect reruns after paint, and a quick second Escape must still close.
        if (!input.value) return;
        e.preventDefault();
        e.stopPropagation();
        clear();
        input.focus();
        return;
      }

      const slash = e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target);
      // Pressed again in the field, the find shortcut is the browser's own.
      const find = e.key === 'f' && !e.altKey && (IS_MAC ? e.metaKey : e.ctrlKey)
        && document.activeElement !== input;
      if (!slash && !find) return;
      e.preventDefault();
      input.focus();
      input.select();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [clear]);

  // Settings opens with this field focused, ready to type. On a touch screen
  // that would raise the keyboard over the settings, so let go of it there.
  useEffect(() => {
    if (globalThis.matchMedia?.('(pointer: coarse)').matches) inputRef.current?.blur();
  }, []);

  return { inputRef, query, results, active, preload, change, clear, pick, onKeyDown };
}

const announce = (results) => {
  if (!results) return '';
  return results.length === 0 ? copy.none : copy.found(results.length);
};

/** The field in the dialog header. */
export const SettingsSearchField = ({ search }) => {
  const { inputRef, query, results, active, preload, change, clear, onKeyDown } = search;
  const listed = Boolean(results?.length);

  return (
    <div className="settings-search" onPointerEnter={preload}>
      <Input
        ref={inputRef}
        pill
        gap="8px"
        wrapperStyle={{ height: 32, padding: '0 4px 0 10px' }}
        icon={<Search size={13} aria-hidden="true" />}
        type="text"
        role="combobox"
        aria-label={copy.label}
        aria-autocomplete="list"
        aria-expanded={listed}
        aria-controls={listed ? LIST_ID : undefined}
        aria-activedescendant={listed ? optionId(active) : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={copy.placeholder}
        value={query}
        onFocus={preload}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
        suffix={query ? (
          <IconButton
            size="sm"
            label={copy.clear}
            onClick={() => { clear(); inputRef.current?.focus(); }}
          >
            <XLg size={11} />
          </IconButton>
        ) : (
          <kbd className="um-kbd settings-search__key" aria-hidden="true">/</kbd>
        )}
      />
      <span role="status" className="sr-only">{announce(results)}</span>
    </div>
  );
};

/**
 * One match. A row with no hint and no options has its tab's name as second
 * line, so that name is not said again beside it or under a row of that name.
 */
const ResultText = ({ entry }) => {
  const line = entry.description === entry.label ? null : entry.description;
  return (
    <>
      <span className="settings-row__text">
        <span className="settings-row__label">{entry.label}</span>
        {line && <small className="settings-row__desc">{line}</small>}
      </span>
      {entry.tabLabel !== entry.label && entry.tabLabel !== line && (
        <span className="settings-result__tab">{entry.tabLabel}</span>
      )}
    </>
  );
};

/** The matches, in place of the tab body. `icons` maps a tab id to its icon. */
export const SettingsSearchResults = ({ search, icons }) => {
  const { query, results, active, pick } = search;
  const paneRef = useRef(null);

  // Keep the active row in view by scrolling this pane and nothing around it.
  useEffect(() => {
    const pane = paneRef.current;
    const row = pane?.querySelector('[aria-selected="true"]');
    if (!row) return;
    const above = row.offsetTop - pane.scrollTop;
    const below = above + row.offsetHeight - pane.clientHeight;
    if (active === 0) pane.scrollTop = 0;
    else if (above < 0) pane.scrollTop += above - 8;
    else if (below > 0) pane.scrollTop += below + 8;
  }, [active, results]);

  return (
    <div ref={paneRef} className="settings-scroll settings-scroll--results">
      {results.length === 0 ? (
        <EmptyState
          fill
          icon={<Search size={20} />}
          title={copy.empty.title(query.trim())}
          text={copy.empty.text}
        />
      ) : (
        <div role="listbox" id={LIST_ID} aria-label={copy.results} className="settings-results">
          {results.map((entry, i) => (
            <Button
              key={entry.key}
              variant="bare"
              role="option"
              id={optionId(i)}
              tabIndex={-1}
              aria-selected={i === active}
              className="settings-result"
              onClick={() => pick(entry)}
            >
              <span className="settings-result__icon">{icons[entry.tab]}</span>
              <ResultText entry={entry} />
            </Button>
          ))}
        </div>
      )}
    </div>
  );
};
