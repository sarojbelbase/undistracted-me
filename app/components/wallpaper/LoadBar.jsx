/**
 * The bar of a download. `progress` is 0 to 100, or null when nobody knows how
 * big the file is: then a short piece moves along.
 */
export const LoadBar = ({ progress = null, label }) => (
  <span
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={progress ?? undefined}
    className={`um-loadbar${progress === null ? ' um-loadbar--unknown' : ''}`}
  >
    <span className="um-loadbar__fill" style={progress === null ? undefined : { transform: `scaleX(${progress / 100})` }} />
  </span>
);
