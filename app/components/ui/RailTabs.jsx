import { Fragment, useLayoutEffect, useRef } from 'react';
import { Button } from './Button';

/**
 * RailTabs: the vertical tab rail used by the Settings and Profile Studio
 * panels (`.settings-rail`).
 *
 * Follows the ARIA tabs keyboard contract for a vertical list: Up/Left and
 * Down/Right move between tabs (wrapping), Home/End jump to the first/last.
 *
 * Props:
 *   tabs         – [{ id, label, icon, group?, mark? }]
 *                  `icon` is an element. A change of `group` between two
 *                  neighbouring tabs draws a hairline separator. `mark` is
 *                  { icon, title }: a quiet sign after the label.
 *   groupLabels  – optional { [group]: string }; names a group above its first
 *                  tab, in place of the hairline. Hidden from assistive tech: a
 *                  tablist may only own tabs.
 *   active       – id of the active tab. May be null (Settings shows search
 *                  results over every tab): the first tab stays reachable by Tab
 *   onChange     – (id) => void
 *   ariaLabel    – accessible name of the tablist
 *   spacerBefore – optional index; a flexible spacer is rendered before that
 *                  tab to pin it and the ones after it to the foot of the rail
 *   idPrefix     – prefix for tab ids (`${idPrefix}-tab-${id}`) and the
 *                  `aria-controls` panel ids (`${idPrefix}-panel-${id}`)
 *   className    – extra classes on the <nav>
 *   onPreload    – optional (id) => void, run on hover or focus of a tab so a
 *                  lazy tab body is fetched before the click (no markup change)
 */
export const RailTabs = ({
  tabs,
  groupLabels,
  active,
  onChange,
  ariaLabel,
  spacerBefore = -1,
  idPrefix = 'rail',
  className = '',
  onPreload,
}) => {
  const tabRefs = useRef([]);
  const activeIdx = tabs.findIndex((t) => t.id === active);
  const tabStop = Math.max(0, activeIdx);

  // On a phone the rail is one long row: the picked tab comes to its middle, or
  // nothing would look picked. Only the rail moves, never the page.
  const railRef = useRef(null);
  useLayoutEffect(() => {
    const rail = railRef.current;
    const tab = tabRefs.current[activeIdx];
    if (!rail || !tab || rail.scrollWidth <= rail.clientWidth) return;
    const box = rail.getBoundingClientRect();
    const at = tab.getBoundingClientRect();
    rail.scrollLeft += at.left + at.width / 2 - (box.left + box.width / 2);
  }, [activeIdx]);

  const onKeyDown = (e) => {
    const idx = tabStop;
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
    <nav ref={railRef} className={`settings-rail ${className}`.trim()} role="tablist" aria-orientation="vertical" aria-label={ariaLabel}>
      {tabs.map((tab, i) => {
        const isActive = i === activeIdx;
        const startsGroup = i === 0 || tab.group !== tabs[i - 1].group;
        const groupLabel = startsGroup ? groupLabels?.[tab.group] : null;
        const showSep = startsGroup && !groupLabel && i > 0 && i !== spacerBefore;
        return (
          <Fragment key={tab.id}>
            {i === spacerBefore && (
              <span className="settings-rail__spacer" aria-hidden="true" />
            )}
            {groupLabel && <span className="settings-rail__group" aria-hidden="true">{groupLabel}</span>}
            {showSep && <span className="settings-rail__sep" aria-hidden="true" />}
            <Button
              variant="bare"
              ref={(el) => { tabRefs.current[i] = el; }}
              role="tab"
              id={`${idPrefix}-tab-${tab.id}`}
              aria-controls={`${idPrefix}-panel-${tab.id}`}
              aria-selected={isActive}
              tabIndex={i === tabStop ? 0 : -1}
              className={`settings-rail__item${isActive ? ' settings-rail__item--active' : ''}`}
              onClick={() => onChange(tab.id)}
              onKeyDown={onKeyDown}
              onPointerEnter={onPreload ? () => onPreload(tab.id) : undefined}
              onFocus={onPreload ? () => onPreload(tab.id) : undefined}
            >
              <span className="settings-rail__icon">{tab.icon}</span>
              <span className="settings-rail__label">{tab.label}</span>
              {tab.mark && <span className="settings-rail__mark" title={tab.mark.title} aria-hidden="true">{tab.mark.icon}</span>}
            </Button>
          </Fragment>
        );
      })}
    </nav>
  );
};
