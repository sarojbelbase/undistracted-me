import { colorFor } from './utils';

// Pastel disc + coloured initial, same treatment as the Occasions avatars.
export const Avatar = ({ sub, size = 40 }) => {
  const c = colorFor(sub);
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `color-mix(in srgb, ${c} 14%, transparent)`,
        color: c,
      }}
    >
      {sub.name.trim().charAt(0).toUpperCase()}
    </span>
  );
};
