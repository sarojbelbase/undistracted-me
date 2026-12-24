/**
 * The memory group of About & privacy. It reads when the tab opens and then
 * every few seconds while the page is visible. Nothing is sent anywhere.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_VERSION } from '../../constants/version';
import { formatSize, browserName, readMemory } from '../../utilities/memory';
import { onClockTick } from '../../utilities/sharedClock';
import { Button } from '../ui/Button';
import { SettingsRow, SettingsRows } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { about } from './copy/about';

const { rows, text } = about;
const words = text.memory;
const EVERY_MS = 4000;

const deviceText = ({ gb, orMore }) => (orMore ? words.orMore(`${gb} GB`) : words.about(`${gb} GB`));

/** The plain text for a bug report: numbers only, no tab names or addresses. */
export const report = (m, browser = browserName()) => [
  `${words.report.version}: ${APP_VERSION}`,
  `${words.report.browser}: ${browser}`,
  `${words.thisTab}: ${words.about(formatSize(m.total))}`,
  m.heap && `${words.heap}: ${formatSize(m.heap.used)} / ${formatSize(m.heap.total)}`,
  `${words.pictures}: ${formatSize(m.pictures)}`,
  m.ourTabs && `${words.allTabs}: ${words.open(m.ourTabs.open)}`,
  m.background && `${words.background}: ${words[m.background]}`,
  m.openTabs && `${words.openTabs}: ${words.tabsIn(m.openTabs.tabs, m.openTabs.windows)}`,
  m.saved && `${words.report.saved}: ${formatSize(m.saved)}`,
  m.device && `${words.report.device}: ${deviceText(m.device)}`,
].filter(Boolean).join('\n');

const useMemoryReading = () => {
  const [reading, setReading] = useState(null);
  useEffect(() => {
    let last = 0;
    let live = true;
    const tick = () => {
      if (document.hidden || Date.now() - last < EVERY_MS) return;
      last = Date.now();
      readMemory().then((next) => { if (live) setReading(next); });
    };
    const stop = onClockTick(tick);
    // Pictures that were still loading are counted a moment later.
    const again = setTimeout(() => { last = 0; tick(); }, 600);
    return () => {
      live = false;
      clearTimeout(again);
      stop();
    };
  }, []);
  return reading;
};

const CopyButton = ({ reading }) => {
  const [label, setLabel] = useState(words.copy);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(async () => {
    let next = words.copied;
    try {
      await navigator.clipboard.writeText(report(reading));
    } catch {
      next = words.copyFailed;
    }
    setLabel(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLabel(words.copy), 2000);
  }, [reading]);
  return (
    <Button variant="ghost" size="sm" onClick={copy}>
      <span aria-live="polite">{label}</span>
    </Button>
  );
};

/** This tab: the total, its parts as one bar and a legend with the same numbers. */
const ThisTab = ({ heap, pictures, total, sharing }) => {
  let note = words.noHeap;
  // Said beside the total, which holds the heap of every tab that shares it.
  if (heap) note = sharing > 1 ? words.shared(sharing) : words.counted;
  const parts = [
    // The heap is also shown against what the browser has set aside for it.
    heap && { id: 'heap', label: words.heap, bytes: heap.used, value: words.of(formatSize(heap.used), formatSize(heap.total)) },
    { id: 'pictures', label: words.pictures, bytes: pictures },
  ].filter(Boolean);
  return (
    <div className="memory-tab">
      <SettingsRow
        label={words.thisTab}
        description={note}
      >
        <span className="memory-figure memory-figure--total">{words.about(formatSize(total))}</span>
      </SettingsRow>
      {heap ? (
        <>
          <div className="memory-bar" aria-hidden="true">
            {parts.map(({ id, bytes }) => (
              <span key={id} data-part={id} style={{ flexGrow: bytes }} />
            ))}
          </div>
          <ul className="memory-legend">
            {parts.map(({ id, label, bytes, value }) => (
              <li key={id} data-part={id}>
                {label} <span className="memory-figure">{value ?? formatSize(bytes)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
};

const Line = ({ label, hint, value }) => (
  <SettingsRow label={label} description={hint}>
    <span className="memory-figure">{value}</span>
  </SettingsRow>
);

export const Memory = () => {
  const m = useMemoryReading();
  const real = browserName().startsWith('Firefox') ? words.real.firefox : words.real.chrome;
  return (
    <SettingsSection
      anchor="memory"
      title={rows.memory.label}
      action={m ? <CopyButton reading={m} /> : null}
    >
      <div className="memory">
        {m ? (
          <>
            <SettingsRows>
              <ThisTab heap={m.heap} pictures={m.pictures} total={m.total} sharing={m.ourTabs?.sharing} />
              {m.ourTabs ? (
                <Line label={words.allTabs} value={words.open(m.ourTabs.open)} />
              ) : null}
              {m.background ? (
                <Line label={words.background} hint={words[`${m.background}Hint`]} value={words[m.background]} />
              ) : null}
              {m.openTabs ? (
                <Line label={words.openTabs} value={words.tabsIn(m.openTabs.tabs, m.openTabs.windows)} />
              ) : null}
              {m.saved ? <Line label={words.saved} hint={words.savedHint} value={formatSize(m.saved)} /> : null}
              {m.device ? <Line label={words.computer} hint={words.deviceHint} value={deviceText(m.device)} /> : null}
            </SettingsRows>
            {m.heap ? <p className="settings-intro">{real}</p> : null}
          </>
        ) : null}
      </div>
    </SettingsSection>
  );
};
