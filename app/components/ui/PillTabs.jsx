import { useEffect, useRef } from 'react';

/**
 * PillTabs: a horizontal row of pill tabs with optional icon and count. The
 * shared "browse by category" control for galleries (the Widgets dialog), built
 * to the ARIA tabs pattern: one tab stop (roving tabindex), Left/Right/Home/End
 * move and select, and the active tab scrolls into view when the row overflows.
 *
 * Props:
 *   tabs        – Array of { id, label, icon?, count?, dividerBefore? }
 *   value       – id of the selected tab
 *   onChange    – (id) => void
 *   ariaLabel   – accessible name of the tablist
 *   panelId     – id of the tab panel the tabs control (aria-controls)
 *   className   – extra classes on the tablist
 *
 * Styling lives in app/styles/_ui.scss (.um-pilltabs*).
 */
export const PillTabs = ({ tabs, value, onChange, ariaLabel, panelId, className = '' }) => {
  const refs = useRef({});

  // Keep the selected tab visible when the row scrolls horizontally.
  useEffect(() => {
    refs.current[value]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [value]);

  const onKeyDown = (e) => {
    const i = tabs.findIndex((t) => t.id === value);
    let next;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else return;
    e.preventDefault();
    onChange(tabs[next].id);
    refs.current[tabs[next].id]?.focus();
  };

  // With no selected tab (e.g. while searching) the first tab stays the single
  // tab stop, so the row never becomes unreachable from the keyboard.
  const hasSelected = tabs.some((t) => t.id === value);

  return (
    <div role="tablist" aria-label={ariaLabel} className={`um-pilltabs ${className}`.trim()}>
      {tabs.map((tab, index) => {
        const selected = tab.id === value;
        return (
          <span key={tab.id} className="um-pilltabs__item">
            {tab.dividerBefore && <span className="um-pilltabs__divider" aria-hidden="true" />}
            <button
              ref={(el) => { refs.current[tab.id] = el; }}
              type="button"
              role="tab"
              id={`${panelId ?? 'tabs'}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected || (!hasSelected && index === 0) ? 0 : -1}
              className={`um-pilltabs__tab${selected ? ' um-pilltabs__tab--active' : ''}`}
              onClick={() => onChange(tab.id)}
              onKeyDown={onKeyDown}
            >
              {tab.icon && <span className="um-pilltabs__icon" aria-hidden="true">{tab.icon}</span>}
              <span className="um-pilltabs__label">{tab.label}</span>
              {tab.count != null && <span className="um-pilltabs__count">{tab.count}</span>}
            </button>
          </span>
        );
      })}
    </div>
  );
};
