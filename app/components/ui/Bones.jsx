// Bars where the words will be, while a list is on its way. They wait a moment,
// so a quick answer shows none, and take the color of the words around them.

const WIDTHS = Object.freeze([62, 44, 71]);

export const Bones = ({ label, widths = WIDTHS, tight = false }) => (
  <div className={`um-bones${tight ? ' um-bones--tight' : ''}`} role="status" aria-label={label}>
    {widths.map((width) => <span key={width} style={{ width: `${width}%` }} />)}
  </div>
);
