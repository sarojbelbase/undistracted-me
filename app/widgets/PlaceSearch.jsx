/**
 * A search field over a short list to pick from: the cities of the Clock and
 * Weather settings. The list keeps room for `rows` rows, so the dialog does not
 * change height while you type. Arrow keys move through it, Enter picks the first.
 *
 * items: { id, title, note, meta, selected, onPick }
 */
import { useRef } from 'react';
import { Check2, Search } from '../icons';
import { Input } from '../components/ui/Input';
import '../styles/_place-search.scss';

export const PlaceSearch = ({ query, onQuery, placeholder, items, status, rows = 4, autoFocus = false }) => {
  const list = useRef(null);
  const buttons = () => [...(list.current?.querySelectorAll('button') ?? [])];

  const onKeyDown = (e) => {
    const all = buttons();
    const at = all.indexOf(e.target);
    if (e.key === 'ArrowDown') { e.preventDefault(); all[at + 1]?.focus(); }
    else if (e.key === 'ArrowUp' && at >= 0) {
      e.preventDefault();
      (at === 0 ? e.currentTarget.querySelector('input') : all[at - 1]).focus();
    } else if (e.key === 'Enter' && at < 0 && query.trim()) { e.preventDefault(); items[0]?.onPick(); }
  };

  return (
    <div className="um-places" onKeyDown={onKeyDown} role="presentation">
      <Input pill
        type="search"
        icon={<Search size={12} />}
        placeholder={placeholder}
        aria-label={placeholder}
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        autoComplete="off"
        autoFocus={autoFocus}
      />
      <ul ref={list} className="um-places__list" style={{ '--um-places-rows': rows }}>
        {items.map(({ id, title, note, meta, selected, onPick }) => (
          <li key={id}>
            <button type="button" className="um-places__item" aria-pressed={selected} onClick={onPick}>
              {selected === undefined ? null : (
                <span className="um-places__check" aria-hidden="true">{selected ? <Check2 size={13} /> : null}</span>
              )}
              <span className="um-places__title">{title}</span>
              {note ? <span className="um-places__note">{note}</span> : null}
              {meta ? <span className="um-places__meta">{meta}</span> : null}
            </button>
          </li>
        ))}
        {status ? <li className="um-places__status" role="status">{status}</li> : null}
      </ul>
    </div>
  );
};
