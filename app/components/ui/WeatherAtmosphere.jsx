// ── Weather scenes ───────────────────────────────────────────────────────────
// Layered, drifting sky behind the Expressive weather face. Styles and
// keyframes live in app/styles/widgets/_weather-scene.scss (.wx-*). All motion
// is transform / opacity, so it stays on the compositor.

/** Wind tier from gust speed (km/h): calm < 20, breezy 20-44, strong 45-64, storm 65+ */
const windTier = (gust) => {
  if (gust >= 65) return 'storm';
  if (gust >= 45) return 'strong';
  if (gust >= 20) return 'breezy';
  return 'calm';
};

// speed multiplier and rain lean per tier
const TIER = {
  calm: { k: 1, ang: 8, dx: -32 },
  breezy: { k: 1.3, ang: 14, dx: -57 },
  strong: { k: 1.7, ang: 20, dx: -84 },
  storm: { k: 2.4, ang: 26, dx: -112 },
};

// ── Finer-grain grouping for visuals (independent of quip getConditionGroup) ─
const getAtmosphereGroup = (code) => {
  if (code >= 95) return 'thunder';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 45 || code === 48) return 'fog';
  if (code === 3) return 'cloudy';
  if (code === 1 || code === 2) return 'partly_cloudy';
  return 'clear';
};

/** Human-readable label for the atmospheric effect shown in the widget corner */
export const getAtmosphereLabel = (code, isDay) => {
  const group = getAtmosphereGroup(code ?? 0);
  if (group === 'thunder') return 'Thunderstorm';
  if (group === 'snow') return 'Snowfall';
  if (group === 'rain') return 'Rain';
  if (group === 'drizzle') return 'Drizzle';
  if (group === 'fog') return 'Foggy';
  if (group === 'cloudy') return 'Overcast';
  if (group === 'partly_cloudy') return isDay ? 'Partly cloudy' : 'Partly cloudy night';
  return isDay ? 'Sunny' : 'Clear night';
};

// ── Shared pieces ────────────────────────────────────────────────────────────

/** Gradient defs shared by every svg in the scene (userSpaceOnUse, cloud viewBox 0 0 120 64). */
const Defs = () => (
  <svg className="wx-defs" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="wx-cg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="62">
        <stop offset="0" style={{ stopColor: 'var(--wx-cloud-hi)' }} />
        <stop offset="1" style={{ stopColor: 'var(--wx-cloud-lo)' }} />
      </linearGradient>
      <linearGradient id="wx-cs" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="62">
        <stop offset="0" style={{ stopColor: 'var(--wx-storm-hi)' }} />
        <stop offset="1" style={{ stopColor: 'var(--wx-storm-lo)' }} />
      </linearGradient>
      <linearGradient id="wx-mg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={{ stopColor: 'var(--wx-moon-hi)' }} />
        <stop offset="1" style={{ stopColor: 'var(--wx-moon-lo)' }} />
      </linearGradient>
    </defs>
  </svg>
);

const CLOUD_SHAPES = {
  a: (
    <g>
      <rect x="8" y="36" width="104" height="22" rx="11" />
      <circle cx="34" cy="38" r="16" />
      <circle cx="58" cy="28" r="24" />
      <circle cx="86" cy="36" r="18" />
      <circle cx="102" cy="44" r="12" />
    </g>
  ),
  b: (
    <g>
      <rect x="6" y="34" width="108" height="24" rx="12" />
      <circle cx="28" cy="42" r="14" />
      <circle cx="50" cy="32" r="20" />
      <circle cx="74" cy="24" r="18" />
      <circle cx="96" cy="38" r="20" />
    </g>
  ),
};

/**
 * One drifting cloud. x/y/w in px, t = seconds per crossing (bigger = slower),
 * d = start offset in seconds (negative = already mid-flight on mount),
 * hold = stays in place and only sways.
 */
const Cloud = ({ v = 'a', x, y, w, t, d = 0, op = 1, storm = false, hold = false }) => (
  <div
    className={`wx-cloud${storm ? ' wx-cloud--storm' : ''}${hold ? ' wx-cloud--hold' : ''}`}
    style={{ '--x': `${x}px`, '--y': `${y}px`, '--w': `${w}px`, '--t': `${t}s`, '--d': `${d}s`, '--op': op }}
  >
    <svg viewBox="0 0 120 64" aria-hidden="true">{CLOUD_SHAPES[v]}</svg>
  </div>
);

const Sun = () => (
  <div className="wx-sun">
    <div className="wx-sun__glow" />
    <div className="wx-sun__rays" />
    <div className="wx-sun__rays wx-sun__rays--b" />
    <div className="wx-sun__disc" />
  </div>
);

const STARS = [
  [150, 18, 2, 3.4, 0], [178, 40, 3, 4.6, 1.2], [204, 14, 2, 3.8, 2.1], [128, 56, 2, 5, 0.6],
  [220, 58, 2, 4.2, 1.7], [112, 22, 2, 4.4, 2.6], [190, 76, 2, 3.6, 0.9],
];

const Moon = () => (
  <>
    <div className="wx-moon">
      <div className="wx-moon__glow" />
      <svg className="wx-moon__disc" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M24 3a17 17 0 1 0 13 24A14 14 0 0 1 24 3z" />
      </svg>
    </div>
    {STARS.map(([x, y, s, t, d]) => (
      <div key={`${x}-${y}`} className="wx-star" style={{ '--x': `${x}px`, '--y': `${y}px`, '--s': `${s}px`, '--t': `${t}s`, '--d': `${d}s` }} />
    ))}
  </>
);

// deterministic spread so shots are repeatable
const spread = (n, seed = 1) => Array.from({ length: n }, (_, i) => {
  const r = Math.sin((i + 1) * 12.9898 * seed) * 43758.5453;
  return r - Math.floor(r);
});

const Rain = ({ n = 16, heavy = false, soft = false }) => (
  <>
    {spread(n, heavy ? 2 : 1).map((r, i) => (
      <div
        key={i}
        className="wx-drop"
        style={{
          '--x': `${(i / n) * 100 + r * 4}%`,
          '--h': `${(soft ? 9 : 13) + r * (heavy ? 12 : 8)}px`,
          '--w': soft ? '1px' : heavy ? '2px' : '1.5px',
          '--a': soft ? 0.45 : 0.75,
          '--t': `${(heavy ? 0.5 : soft ? 1.25 : 0.7) + r * 0.25}s`,
          '--d': `${-r * 1.4}s`,
        }}
      />
    ))}
  </>
);

const Snow = ({ n = 16 }) => (
  <>
    {spread(n, 3).map((r, i) => (
      <div
        key={i}
        className="wx-flake"
        style={{
          '--x': `${(i / n) * 100 + r * 3}%`,
          '--s': `${2 + Math.round(r * 3)}px`,
          '--a': 0.55 + r * 0.4,
          '--sw': `${6 + r * 10}px`,
          '--t': `${5 + r * 4}s`,
          '--d': `${-r * 9}s`,
        }}
      />
    ))}
  </>
);

const Bolt = () => (
  <>
    <div className="wx-flash" />
    <svg className="wx-bolt" viewBox="0 0 22 46" aria-hidden="true">
      <path d="M14 0 3 25h6l-3 21L19 17h-7z" />
    </svg>
  </>
);

// ── Scenes ───────────────────────────────────────────────────────────────────

const SCENES = {
  clear_day: () => <Sun />,
  clear_night: () => <Moon />,
  partly_day: () => (
    <>
      <Sun />
      <Cloud v="b" x={130} y={20} w={118} t={46} d={-12} op={0.95} />
      <Cloud v="a" x={60} y={-4} w={78} t={70} d={-48} op={0.55} />
      <Cloud v="a" x={200} y={46} w={90} t={58} d={-30} op={0.8} />
    </>
  ),
  partly_night: () => (
    <>
      <Moon />
      <Cloud v="b" x={120} y={16} w={120} t={50} d={-14} op={0.9} />
      <Cloud v="a" x={50} y={46} w={84} t={72} d={-40} op={0.5} />
    </>
  ),
  cloudy: () => (
    <>
      <Cloud v="a" x={40} y={-10} w={92} t={80} d={-50} op={0.5} />
      <Cloud v="b" x={150} y={-6} w={130} t={52} d={-10} op={0.95} />
      <Cloud v="a" x={96} y={30} w={110} t={64} d={-36} op={0.8} />
      <Cloud v="b" x={190} y={50} w={96} t={44} d={-22} op={0.65} />
    </>
  ),
  drizzle: () => (
    <>
      <Cloud v="b" x={80} y={-14} w={150} t={90} d={-30} op={0.95} storm />
      <Cloud v="a" x={170} y={-6} w={110} t={60} d={-10} op={0.9} storm />
      <Rain n={9} soft />
    </>
  ),
  rain: () => (
    <>
      <Cloud v="a" x={30} y={-14} w={120} t={96} d={-60} op={0.8} storm />
      <Cloud v="b" x={90} y={-18} w={160} t={70} d={-24} op={1} storm />
      <Cloud v="a" x={170} y={-8} w={120} t={52} d={-8} op={0.95} storm />
      <Rain n={16} />
    </>
  ),
  snow: () => (
    <>
      <Cloud v="b" x={70} y={-14} w={150} t={90} d={-28} op={0.95} />
      <Cloud v="a" x={170} y={-8} w={110} t={62} d={-8} op={0.85} />
      <Snow n={16} />
    </>
  ),
  fog: () => (
    <>
      <div className="wx-fog" style={{ '--y': '-8px', '--h': '72px', '--a': 0.5, '--t': '16s' }} />
      <div className="wx-fog" style={{ '--y': '26px', '--h': '60px', '--a': 0.4, '--t': '21s', '--d': '-6s' }} />
      <div className="wx-fog" style={{ '--y': '62px', '--h': '54px', '--a': 0.3, '--t': '18s', '--d': '-11s' }} />
      <Cloud v="b" x={110} y={6} w={130} t={110} d={-40} op={0.5} />
    </>
  ),
  thunder: () => (
    <>
      <Cloud v="a" x={20} y={-14} w={120} t={90} d={-50} op={0.9} storm />
      <Cloud v="b" x={90} y={-20} w={170} t={64} d={-20} op={1} storm />
      <Cloud v="a" x={176} y={-8} w={110} t={50} d={-6} op={1} storm />
      <Rain n={18} heavy />
      <Bolt />
    </>
  ),
};

const sceneKey = (group, isDay) => {
  if (group === 'clear') return isDay ? 'clear_day' : 'clear_night';
  if (group === 'partly_cloudy') return isDay ? 'partly_day' : 'partly_night';
  return group;
};

const TINTS = {
  clear_day: '255, 190, 60',
  clear_night: '110, 140, 235',
  partly_day: '255, 200, 90',
  partly_night: '110, 140, 235',
  cloudy: '130, 145, 175',
  drizzle: '100, 130, 185',
  rain: '80, 115, 190',
  snow: '150, 185, 240',
  fog: '140, 150, 170',
  thunder: '90, 100, 190',
};

export const WeatherAtmosphere = ({ weatherCode, isDay, windGust = 0 }) => {
  const group = getAtmosphereGroup(weatherCode ?? 0);
  const key = sceneKey(group, isDay);
  const Scene = SCENES[key];
  const { k, ang, dx } = TIER[windTier(windGust)];
  return (
    <div
      className="wx"
      aria-hidden="true"
      style={{ '--wx-k': k, '--wx-ang': `${ang}deg`, '--wx-dx': `${dx}px`, '--wx-tint': TINTS[key] }}
    >
      <Defs />
      <div className="wx-sky" />
      <div className="wx-in">
        <Scene />
      </div>
    </div>
  );
};
