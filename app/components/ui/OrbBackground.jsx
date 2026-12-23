
/**
 * Animated orb colour-motion background.
 *
 * Props:
 *  - rgb    (string)  : "r,g,b" override; defaults to --w-accent-rgb CSS var
 *  - isDark (boolean) : adjusts opacity for light vs dark backdrop
 *  - zIndex (number)  : stack order, default 0
 *
 * No CSS blur(): it cost memory and GPU time on every frame. Each blob's
 * gradient stops follow the falloff a blurred disc would paint, on a box a
 * little larger than that disc to leave room for the soft edge.
 */

// [stop %, share of the blob's opacity], centre to edge.
const FALLOFF = {
  primary: [[0, 0.92], [8, 0.88], [16, 0.8], [25, 0.7], [35, 0.58], [45, 0.46], [55, 0.34], [65, 0.23], [75, 0.14], [85, 0.05], [93, 0.01], [100, 0]],
  secondary: [[0, 0.87], [8, 0.84], [16, 0.76], [25, 0.65], [35, 0.52], [45, 0.39], [55, 0.26], [65, 0.14], [75, 0.04], [85, 0]],
  tertiary: [[0, 0.83], [8, 0.8], [16, 0.72], [25, 0.61], [35, 0.47], [45, 0.33], [55, 0.19], [65, 0.08], [75, 0.02], [85, 0]],
  quaternary: [[0, 0.84], [8, 0.81], [16, 0.74], [25, 0.63], [35, 0.5], [45, 0.37], [55, 0.23], [65, 0.11], [75, 0.03], [85, 0]],
  quinary: [[0, 0.82], [8, 0.79], [16, 0.72], [25, 0.6], [35, 0.47], [45, 0.32], [55, 0.18], [65, 0.07], [75, 0.02], [85, 0]],
  senary: [[0, 0.82], [8, 0.79], [16, 0.72], [25, 0.61], [35, 0.48], [45, 0.34], [55, 0.2], [65, 0.09], [75, 0.02], [85, 0]],
};

export const OrbBackground = ({ zIndex = 0, rgb, isDark = true }) => {
  const c = rgb
    ? (op) => `rgba(${rgb},${op})`
    : (op) => `rgba(var(--w-accent-rgb),${op})`;

  const glow = (stops, alpha) =>
    `radial-gradient(circle closest-side, ${stops.map(([at, share]) => `${c(+(alpha * share).toFixed(3))} ${at}%`).join(', ')})`;

  // Light-mode needs stronger opacity so orbs show against the pale canvas
  const op = isDark
    ? { p: 0.52, s: 0.32, t: 0.26, q: 0.18, r: 0.22, wash: 0.021 }
    : { p: 0.5, s: 0.3, t: 0.24, q: 0.16, r: 0.2, wash: 0.03 };

  return (
    <>
      {/* ── Group A: main CW spin (40 s) ── */}
      <div aria-hidden className="orb-animated" style={{
        position: 'fixed', inset: 0, zIndex,
        animation: 'orbSpin 40s linear infinite',
        transformOrigin: '50% 50%',
        pointerEvents: 'none',
        willChange: 'transform',
      }}>
        {/* Primary: centre bloom */}
        <div style={{
          position: 'absolute',
          width: '92vmin', height: '92vmin',
          top: 'calc(50vh - 46vmin)', left: 'calc(50vw - 46vmin)',
          background: glow(FALLOFF.primary, op.p),
          animation: 'orbBloom 7s ease-in-out infinite',
        }} />
        {/* Secondary: top-right */}
        <div style={{
          position: 'absolute',
          width: '78vmin', height: '78vmin',
          top: 'calc(6vh - 12vmin)', right: 'calc(4vw - 12vmin)',
          background: glow(FALLOFF.secondary, op.s),
        }} />
      </div>

      {/* ── Group B: CCW spin (28 s) ── */}
      <div aria-hidden className="orb-animated" style={{
        position: 'fixed', inset: 0, zIndex,
        animation: 'orbCounter 28s linear infinite',
        transformOrigin: '50% 50%',
        pointerEvents: 'none',
        willChange: 'transform',
      }}>
        {/* Tertiary: bottom-left */}
        <div style={{
          position: 'absolute',
          width: '74vmin', height: '74vmin',
          bottom: 'calc(6vh - 13vmin)', left: 'calc(3vw - 13vmin)',
          background: glow(FALLOFF.tertiary, op.t),
        }} />
        {/* Quaternary: top-left */}
        <div style={{
          position: 'absolute',
          width: '66vmin', height: '66vmin',
          top: 'calc(12vh - 12vmin)', left: 'calc(4vw - 12vmin)',
          background: glow(FALLOFF.quaternary, op.q),
        }} />
      </div>

      {/* ── Group C: slow CW drift (60 s): fills bottom-right & mid voids ── */}
      <div aria-hidden className="orb-animated" style={{
        position: 'fixed', inset: 0, zIndex,
        animation: 'orbDrift 60s linear infinite',
        transformOrigin: '50% 50%',
        pointerEvents: 'none',
        willChange: 'transform',
      }}>
        {/* Quinary: bottom-right */}
        <div style={{
          position: 'absolute',
          width: '70vmin', height: '70vmin',
          bottom: 'calc(5vh - 12vmin)', right: 'calc(4vw - 12vmin)',
          background: glow(FALLOFF.quinary, op.r),
        }} />
        {/* Senary: mid-left */}
        <div style={{
          position: 'absolute',
          width: '58vmin', height: '58vmin',
          top: 'calc(40vh - 11vmin)', left: 'calc(2vw - 11vmin)',
          background: glow(FALLOFF.senary, op.q),
        }} />
      </div>

      {/* A faint even tint: the light an 18 s shimmer layer averaged to. */}
      <div aria-hidden style={{ position: 'fixed', inset: 0, zIndex, background: c(op.wash), pointerEvents: 'none' }} />
    </>
  );
};

