import { Fragment, useRef } from 'react';
import { Button } from './Button';

/**
 * RailTabs: the vertical tab rail used by the Settings and Profile Studio
 * panels (`.settings-rail`), and, as the `sub` variant, the Accounts menu.
 *
 * Follows the ARIA tabs keyboard contract for a vertical list: Up/Left and
 * Down/Right move between tabs (wrapping), Home/End jump to the first/last.
 *
 * Props:
 *   tabs         – [{ id, label, icon, group?, meta?, status? }]
 *                  `icon` is an element. A change of `group` between two
 *                  neighbouring tabs draws a hairline separator. `meta` is a
 *                  muted second line under the label. `status` ('on' | 'off' |
 *                  'error') adds a trailing dot (decorative: put the words in
 *                  `meta`).
 *   active       – id of the active tab
 *   onChange     – (id) => void
 *   ariaLabel    – accessible name of the tablist
 *   spacerBefore – optional index; a flexible spacer is rendered before that
 *                  tab to pin it and the ones after it to the foot of the rail
 *   idPrefix     – prefix for tab ids (`${idPrefix}-tab-${id}`) and the
 *                  `aria-controls` panel ids (`${idPrefix}-panel-${id}`)
 *   variant      – 'main' (default) | 'sub' (a rail nested inside a panel)
 *   className    – extra classes on the <nav>
 *   onPreload    – optional (id) => void, run on hover or focus of a tab so a
 *                  lazy tab body is fetched before the click (no markup change)
 */
export const RailTabs = ({
  tabs,
  active,
  onChange,
  ariaLabel,
  spacerBefore = -1,
  idPrefix = 'rail',
  variant = 'main',
  className = '',
  onPreload,
}) => {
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

  const navClass = `settings-rail${variant === 'sub' ? ' settings-rail--sub' : ''} ${className}`.trim();

  return (
    <nav className={navClass} role="tablist" aria-orientation="vertical" aria-label={ariaLabel}>
      {tabs.map((tab, i) => {
        const isActive = tab.id === active;
        const showSep = i > 0 && i !== spacerBefore && tab.group !== tabs[i - 1].group;
        return (
          <Fragment key={tab.id}>
            {i === spacerBefore && (
              <span className="settings-rail__spacer" aria-hidden="true" />
            )}
            {showSep && <span className="settings-rail__sep" aria-hidden="true" />}
            <Button
              variant="bare"
              ref={(el) => { tabRefs.current[i] = el; }}
              role="tab"
              id={`${idPrefix}-tab-${tab.id}`}
              aria-controls={`${idPrefix}-panel-${tab.id}`}
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              className={`settings-rail__item${isActive ? ' settings-rail__item--active' : ''}`}
              onClick={() => onChange(tab.id)}
              onKeyDown={onKeyDown}
              onPointerEnter={onPreload ? () => onPreload(tab.id) : undefined}
              onFocus={onPreload ? () => onPreload(tab.id) : undefined}
            >
              <span className="settings-rail__icon">{tab.icon}</span>
              {tab.meta ? (
                <span className="settings-rail__text">
                  <span className="settings-rail__label">{tab.label}</span>
                  <span className="settings-rail__meta">{tab.meta}</span>
                </span>
              ) : (
                <span className="settings-rail__label">{tab.label}</span>
              )}
              {tab.status && (
                <span className="settings-rail__dot" data-status={tab.status} aria-hidden="true" />
              )}
            </Button>
          </Fragment>
        );
      })}
    </nav>
  );
};
