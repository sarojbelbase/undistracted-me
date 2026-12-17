import { Fragment, useRef } from 'react';

/**
 * RailTabs: the vertical tab rail used by the Settings and Profile Studio
 * panels (`.settings-rail`).
 *
 * Follows the ARIA tabs keyboard contract for a vertical list: Up/Left and
 * Down/Right move between tabs (wrapping), Home/End jump to the first/last.
 *
 * Props:
 *   tabs         – [{ id, label, icon }]; `icon` is an element
 *   active       – id of the active tab
 *   onChange     – (id) => void
 *   ariaLabel    – accessible name of the tablist
 *   spacerBefore – optional index; a flexible spacer is rendered before that
 *                  tab to pin it and the ones after it to the foot of the rail
 */
export const RailTabs = ({ tabs, active, onChange, ariaLabel, spacerBefore = -1 }) => {
  const tabRefs = useRef([]);

  const onKeyDown = (e) => {
    const idx = tabs.findIndex((t) => t.id === active);
    let next;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else return;
    e.preventDefault();
    onChange(tabs[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <nav className="settings-rail" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab, i) => {
        const isActive = tab.id === active;
        return (
          <Fragment key={tab.id}>
            {i === spacerBefore && (
              <span className="settings-rail__spacer" aria-hidden="true" />
            )}
            <button
              ref={(el) => { tabRefs.current[i] = el; }}
              role="tab"
              type="button"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              className={`settings-rail__item${isActive ? ' settings-rail__item--active' : ''}`}
              onClick={() => onChange(tab.id)}
              onKeyDown={onKeyDown}
            >
              <span className="settings-rail__icon">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          </Fragment>
        );
      })}
    </nav>
  );
};
