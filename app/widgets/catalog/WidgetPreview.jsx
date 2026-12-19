import React from 'react';
import '../../styles/_widget-preview.scss';

/**
 * WidgetPreview: a quiet, theme-aware miniature of a widget for the catalogue.
 *
 * Why not render the real widget? Twenty-one live widgets inside a dialog would
 * fetch weather, feeds and calendars just to be looked at, and cost RAM on the
 * one screen whose job is to be light. These are static, hand-built sketches
 * drawn from the same tokens as the widgets, so they follow the active theme
 * and accent, and cost a handful of DOM nodes each.
 *
 * Two things are real information, not decoration:
 *   - the FRAME has the widget's true width : height ratio (from its config), so
 *     you see the footprint it will take on the canvas;
 *   - the CONTENT sketches what the widget shows, in one accent touch.
 *
 * All dimensions inside the frame are container-relative (cqw), so a sketch
 * scales with its frame instead of being tuned per size.
 */

// ── primitives ────────────────────────────────────────────────────────────────
const Line = ({ w = '100%', strong = false, accent = false, h = 3.6 }) => (
  <i
    className={`wcp-line${strong ? ' wcp-line--strong' : ''}${accent ? ' wcp-line--accent' : ''}`}
    style={{ width: w, height: `${h}cqw` }}
  />
);

const Dot = ({ size = 9, accent = false, strong = false, ring = false }) => (
  <i
    className={`wcp-dot${accent ? ' wcp-dot--accent' : ''}${strong ? ' wcp-dot--strong' : ''}${ring ? ' wcp-dot--ring' : ''}`}
    style={{ width: `${size}cqw`, height: `${size}cqw` }}
  />
);

const Tile = ({ size = 12, accent = false, round = 3 }) => (
  <i
    className={`wcp-tile${accent ? ' wcp-tile--accent' : ''}`}
    style={{ width: `${size}cqw`, height: `${size}cqw`, borderRadius: `${round}cqw` }}
  />
);

const Chip = ({ w = 16, accent = false }) => (
  <i className={`wcp-chip${accent ? ' wcp-chip--accent' : ''}`} style={{ width: `${w}cqw` }} />
);

const Row = ({ children, gap = 3.5, align = 'center', style }) => (
  <div className="wcp-row" style={{ gap: `${gap}cqw`, alignItems: align, ...style }}>{children}</div>
);

const Stack = ({ children, gap = 2.6, style }) => (
  <div className="wcp-stack" style={{ gap: `${gap}cqw`, ...style }}>{children}</div>
);

const Big = ({ children, size = 24, accent = false }) => (
  <b className={`wcp-big${accent ? ' wcp-big--accent' : ''}`} style={{ fontSize: `${size}cqw` }}>{children}</b>
);

// ── sketches, one per widget type ─────────────────────────────────────────────
const ART = {
  clock: () => (
    <Stack style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
      <Big size={27}>10:24</Big>
      <Line w="34%" strong />
      <Row gap={4} style={{ marginTop: '4cqw' }}><Line w="20%" /><Line w="20%" /></Row>
    </Stack>
  ),
  dateToday: () => (
    <Stack style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
      <Big size={38} accent>08</Big>
      <Line w="42%" strong />
      <Line w="28%" />
    </Stack>
  ),
  calendar: () => (
    <Stack gap={4} style={{ flex: 1 }}>
      <Row style={{ justifyContent: 'space-between' }}><Line w="30%" strong /><Row gap={2}><Dot size={4} /><Dot size={4} /></Row></Row>
      <div className="wcp-grid7">
        {Array.from({ length: 35 }, (_, i) => (
          <Dot key={i} size={5.2} accent={i === 17} strong={i === 9 || i === 24} />
        ))}
      </div>
    </Stack>
  ),
  progress: () => (
    <Stack gap={4} style={{ justifyContent: 'center', flex: 1 }}>
      <Row style={{ justifyContent: 'space-between' }}><Line w="38%" strong /><Line w="14%" /></Row>
      <div className="wcp-track"><i className="wcp-fill" style={{ width: '62%' }} /></div>
      <Line w="52%" />
    </Stack>
  ),
  countdown: () => (
    <Stack style={{ alignItems: 'flex-start', justifyContent: 'center', flex: 1 }} gap={3}>
      <Line w="38%" strong />
      <Big size={34} accent>12</Big>
      <Line w="46%" />
    </Stack>
  ),
  pomodoro: () => (
    <Stack style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }} gap={4}>
      <div className="wcp-ring">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="42" className="wcp-ring__track" />
          <circle cx="50" cy="50" r="42" className="wcp-ring__arc" strokeDasharray="165 264" transform="rotate(-90 50 50)" />
        </svg>
        <Big size={15}>25:00</Big>
      </div>
      <Row gap={4}><Dot size={8} strong /><Dot size={8} /></Row>
    </Stack>
  ),
  tasks: () => (
    <Stack gap={5} style={{ justifyContent: 'center', flex: 1 }}>
      {[['66%', true], ['78%', false], ['58%', false], ['70%', false]].map(([w, done], i) => (
        <Row key={i} gap={4}>
          <Dot size={8} ring={!done} strong={done} />
          <Line w={w} strong={!done} />
        </Row>
      ))}
    </Stack>
  ),
  notes: () => (
    <Stack gap={4.2} style={{ flex: 1 }}>
      <Line w="46%" strong h={4.4} />
      <Line /><Line w="92%" /><Line w="97%" /><Line w="64%" />
    </Stack>
  ),
  events: () => (
    <Stack gap={5} style={{ justifyContent: 'center', flex: 1 }}>
      {[true, false, false].map((first, i) => (
        <Row key={i} gap={4}>
          <i className={`wcp-bar${first ? ' wcp-bar--accent' : ''}`} />
          <Stack gap={2}><Line w={first ? '24cqw' : '20cqw'} strong /><Line w={first ? '44cqw' : '36cqw'} /></Stack>
          <Chip w={12} accent={first} />
        </Row>
      ))}
    </Stack>
  ),
  occasions: () => (
    <Stack gap={5} style={{ justifyContent: 'center', flex: 1 }}>
      {[true, false, false].map((first, i) => (
        <Row key={i} gap={4}>
          <Dot size={13} accent={first} strong={!first} />
          <Stack gap={2}><Line w="30cqw" strong /><Line w="20cqw" /></Stack>
          <Chip w={13} accent={first} />
        </Row>
      ))}
    </Stack>
  ),
  expense: () => (
    <Stack gap={5} style={{ flex: 1 }}>
      <Line w="40%" strong h={5} />
      <div className="wcp-bars">
        {[38, 62, 46, 78, 54, 90].map((h, i) => (
          <i key={i} className={`wcp-vbar${i === 5 ? ' wcp-vbar--accent' : ''}`} style={{ height: `${h}%` }} />
        ))}
      </div>
      <Line w="56%" />
    </Stack>
  ),
  stock: () => (
    <Stack gap={4} style={{ flex: 1 }}>
      <Row style={{ justifyContent: 'space-between' }}><Line w="26%" strong /><Chip w={17} accent /></Row>
      <svg className="wcp-spark" viewBox="0 0 100 44" preserveAspectRatio="none" aria-hidden="true">
        <polyline points="0,34 14,30 26,33 40,20 54,24 68,12 82,16 100,5" />
      </svg>
      <Line w="48%" />
    </Stack>
  ),
  subscriptions: () => (
    <Stack gap={5} style={{ justifyContent: 'center', flex: 1 }}>
      {[true, false, false].map((first, i) => (
        <Row key={i} gap={4}>
          <Tile size={13} accent={first} />
          <Line w="30cqw" strong />
          <Chip w={14} />
        </Row>
      ))}
    </Stack>
  ),
  weather: () => (
    <Stack gap={5} style={{ justifyContent: 'center', flex: 1 }}>
      <Row gap={5}>
        <svg className="wcp-sun" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="8" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <line key={a} x1="20" y1="5" x2="20" y2="9" transform={`rotate(${a} 20 20)`} />
          ))}
        </svg>
        <Big size={22}>21°</Big>
      </Row>
      <Row gap={6} style={{ justifyContent: 'space-between' }}>
        {[0, 1, 2, 3].map((i) => (
          <Stack key={i} gap={2.4} style={{ alignItems: 'center' }}><Dot size={7} strong={i === 0} /><Line w="9cqw" /></Stack>
        ))}
      </Row>
    </Stack>
  ),
  rss: () => (
    <Stack gap={5} style={{ justifyContent: 'center', flex: 1 }}>
      {[0, 1, 2].map((i) => (
        <Row key={i} gap={4}>
          <Tile size={15} accent={i === 0} />
          <Stack gap={2.2}><Line w="34cqw" strong /><Line w="24cqw" /></Stack>
        </Row>
      ))}
    </Stack>
  ),
  dailys: () => (
    <Stack gap={4} style={{ flex: 1 }}>
      <Big size={30} accent>“</Big>
      <Line /><Line w="88%" /><Line w="58%" />
      <Line w="26%" strong style={{ marginTop: 2 }} />
    </Stack>
  ),
  media: () => (
    <Stack gap={4.5} style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
      <Tile size={40} accent round={5} />
      <Line w="52%" strong />
      <Row gap={5}><Dot size={7} strong /><Dot size={11} accent /><Dot size={7} strong /></Row>
    </Stack>
  ),
  bookmark: () => (
    <div className="wcp-tiles" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
      {Array.from({ length: 6 }, (_, i) => <Tile key={i} size={26} accent={i === 0} round={5} />)}
    </div>
  ),
  quickAccess: () => (
    <Row gap={5} style={{ justifyContent: 'space-between', flex: 1 }}>
      {Array.from({ length: 6 }, (_, i) => <Tile key={i} size={11} accent={i === 1} round={3.4} />)}
    </Row>
  ),
  pocket: () => (
    <Stack gap={5} style={{ flex: 1, justifyContent: 'center' }}>
      <div className="wcp-card"><Line w="90%" /><Line w="64%" /><Chip w={14} accent /></div>
      <div className="wcp-card"><Line w="82%" /><Line w="48%" /></div>
    </Stack>
  ),
  watcher: () => (
    <Stack gap={5} style={{ justifyContent: 'center', flex: 1 }}>
      {[true, false, false].map((changed, i) => (
        <Row key={i} gap={4}>
          <Dot size={7} accent={changed} strong={!changed} />
          <Stack gap={2}><Line w="30cqw" strong /><Line w="38cqw" /></Stack>
          {changed && <Chip w={13} accent />}
        </Row>
      ))}
    </Stack>
  ),
};

/** Widget types that have a bespoke sketch (a test keeps this equal to the registry). */
export const PREVIEWED_TYPES = Object.keys(ART);

/** Generic fallback for a widget type this file has not drawn yet. */
const FallbackArt = () => (
  <Stack gap={4.5} style={{ justifyContent: 'center', flex: 1 }}>
    <Line w="42%" strong /><Line /><Line w="78%" /><Line w="55%" />
  </Stack>
);

/**
 * @param {{type: string, w: number, h: number}} props  Widget type and its
 *   default grid footprint (config.js `w` and `h`), which sets the frame ratio.
 */
export const WidgetPreview = ({ type, w, h }) => {
  const Art = ART[type] ?? FallbackArt;
  return (
    <div className="wcp" style={{ '--r': w / h }} aria-hidden="true">
      <div className="wcp__inner"><Art /></div>
    </div>
  );
};
