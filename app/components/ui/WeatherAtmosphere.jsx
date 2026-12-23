// ── Weather sky ──────────────────────────────────────────────────────────────
// The picture beside the temperature on the Expressive weather face: one
// composition per kind of sky, never a backdrop. It is drawn in a 90 x 60 box
// that stands on the baseline of the number and ends at its cap height, with
// the right edge on the text margin. It stays inside the box it is given, so
// nothing can pass behind text at any card size.
//
// Each layer is its own svg, so its slow movement (transform and opacity only)
// stays on the compositor. Colours and keyframes: styles/widgets/_weather-scene.scss.

/** The kind of sky for a WMO weather code. */
export const skyKind = (code = 0) => {
  if (code >= 95) return 'thunder';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 45 || code === 48) return 'fog';
  if (code === 3) return 'cloudy';
  if (code === 1 || code === 2) return 'partly';
  return 'clear';
};

/** Gusts (km/h) hurry the sky along: calm, breezy from 20, strong from 45, storm from 65. */
const windSpeed = (gust) => {
  if (gust >= 65) return 2.2;
  if (gust >= 45) return 1.6;
  if (gust >= 20) return 1.25;
  return 1;
};

// ── Pieces ───────────────────────────────────────────────────────────────────

const Layer = ({ move, children }) => (
  <svg className={`wx-layer${move ? ` wx-layer--${move}` : ''}`} viewBox="0 0 90 60" focusable="false">
    {children}
  </svg>
);

/** The gradients the shapes are filled with: each shape is lit from its own top. */
const Paints = () => (
  <svg className="wx-paints" focusable="false">
    <defs>
      {['cloud', 'storm', 'sun', 'moon'].map((name) => (
        <linearGradient key={name} id={`wx-${name}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: `var(--wx-${name}-hi)` }} />
          <stop offset="1" style={{ stopColor: `var(--wx-${name}-lo)` }} />
        </linearGradient>
      ))}
    </defs>
  </svg>
);

// Spans 2 to 61.3 across and 2.8 to 40 down, with a flat base.
const CLOUD = 'M14 40A12 12 0 0 1 12.6 16.1 17 17 0 0 1 44.6 12.6 13.8 13.8 0 1 1 50 40Z';

/** A cloud by the right end of its base. */
const Cloud = ({ right = 90, base = 60, scale, paint = 'cloud', faint }) => (
  <path
    d={CLOUD}
    transform={`translate(${right - 61.3 * scale} ${base - 40 * scale}) scale(${scale})`}
    fill={`url(#wx-${paint})`}
    opacity={faint}
  />
);

const Sun = ({ x, y, r }) => <circle cx={x} cy={y} r={r} fill="url(#wx-sun)" />;

const Moon = ({ x = 0, y = 0, scale = 1 }) => (
  <path
    d="M61.4 11.5A24 24 0 1 0 89.4 40.5 20.2 20.2 0 0 1 61.4 11.5Z"
    transform={`translate(${x} ${y}) scale(${scale})`}
    fill="url(#wx-moon)"
  />
);

const Star = ({ x, y, r }) => (
  <path
    className="wx-star"
    d={`M${x} ${y - r}Q${x} ${y} ${x + r} ${y} ${x} ${y} ${x} ${y + r} ${x} ${y} ${x - r} ${y} ${x} ${y} ${x} ${y - r}Z`}
  />
);

const Drops = ({ at, top = 48, length = 11 }) => (
  <path className="wx-rain" d={at.map((x) => `M${x} ${top}l${-0.3 * length} ${length}`).join('')} />
);

const Flakes = ({ at, r = 2.5 }) => at.map(([x, y]) => <circle key={x} className="wx-snow" cx={x} cy={y} r={r} />);

// ── Skies ────────────────────────────────────────────────────────────────────

const SKIES = {
  clear_day: () => (
    <>
      <Layer move="breathe"><circle className="wx-ring" cx="61" cy="31" r="33" /></Layer>
      <Layer><Sun x={61} y={31} r={27} /></Layer>
    </>
  ),
  clear_night: () => (
    <>
      <Layer><Moon /></Layer>
      <Layer move="twinkle"><Star x={24} y={14} r={6} /><Star x={12} y={42} r={3.5} /></Layer>
      <Layer move="twinkle-b"><Star x={83} y={12} r={4.5} /></Layer>
    </>
  ),
  partly_day: () => (
    <>
      <Layer><Sun x={70} y={21} r={20} /></Layer>
      <Layer move="sway"><Cloud right={80} scale={1.18} /></Layer>
    </>
  ),
  partly_night: () => (
    <>
      <Layer><Moon x={25.6} y={-8} scale={0.72} /></Layer>
      <Layer move="twinkle"><Star x={22} y={10} r={4.5} /></Layer>
      <Layer move="sway"><Cloud right={80} scale={1.12} /></Layer>
    </>
  ),
  cloudy: () => (
    <>
      <Layer move="sway-b"><Cloud right={90} base={36} scale={0.82} faint={0.6} /></Layer>
      <Layer move="sway"><Cloud right={80} scale={1.18} /></Layer>
    </>
  ),
  drizzle: () => (
    <>
      <Layer move="fall"><Drops at={[45, 71]} top={49} length={7} /></Layer>
      <Layer move="fall-b"><Drops at={[58]} top={49} length={7} /></Layer>
      <Layer move="sway"><Cloud base={43} scale={1.1} paint="storm" faint={0.8} /></Layer>
    </>
  ),
  rain: () => (
    <>
      <Layer move="fall"><Drops at={[39, 65]} /></Layer>
      <Layer move="fall-b"><Drops at={[52, 78]} /></Layer>
      <Layer move="sway"><Cloud base={43} scale={1.1} paint="storm" /></Layer>
    </>
  ),
  snow: () => (
    <>
      <Layer move="snow"><Flakes at={[[36, 50], [62, 50]]} /></Layer>
      <Layer move="snow-b"><Flakes at={[[49, 57], [75, 57]]} /></Layer>
      <Layer move="sway"><Cloud base={43} scale={1.1} /></Layer>
    </>
  ),
  fog: () => (
    <>
      <Layer move="sway"><Cloud base={40} scale={1.02} faint={0.85} /></Layer>
      <Layer move="drift"><path className="wx-fog" d="M32 47.5H78" /></Layer>
      <Layer move="drift-b"><path className="wx-fog" d="M42 57.5H87.5" /></Layer>
    </>
  ),
  thunder: () => (
    <>
      <Layer move="fall"><Drops at={[41]} /></Layer>
      <Layer move="fall-b"><Drops at={[79]} /></Layer>
      <Layer move="sway"><Cloud base={43} scale={1.1} paint="storm" /></Layer>
      <Layer move="flash"><path className="wx-bolt" d="M62.5 33 50 49.5h8.2L54 63l16.5-18.5h-9.2L66.5 33Z" /></Layer>
    </>
  ),
};

export const WeatherAtmosphere = ({ weatherCode, isDay, windGust = 0 }) => {
  const kind = skyKind(weatherCode ?? 0);
  const Sky = SKIES[kind] ?? SKIES[`${kind}_${isDay ? 'day' : 'night'}`];
  return (
    <div className="wx" aria-hidden="true" style={{ '--wx-wind': windSpeed(windGust) }}>
      <Paints />
      <div className="wx-sky"><Sky /></div>
    </div>
  );
};
