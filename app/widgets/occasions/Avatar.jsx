import { useState } from 'react';
import { avatarColor, avatarLetter } from './utils';

/** The photo of a person or the first letter of the name on a quiet color of its own. */
export const Avatar = ({ name, photoUrl, size = 30 }) => {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size };

  if (photoUrl && !failed) {
    return <img src={photoUrl} alt="" className="occ-avatar" style={box} onError={() => setFailed(true)} />;
  }
  return (
    <span className="occ-avatar" style={{ ...box, '--tone': avatarColor(name).fg }} aria-hidden="true">
      {avatarLetter(name)}
    </span>
  );
};
