// The name and address of a link whose icon stands alone: shown on hover and on
// keyboard focus, in the shared popup.

import { useState } from 'react';
import { Popup } from './Popup';

/** The address as people read it. */
export const readableUrl = (url) => String(url)
  .replace(/^[a-z]+:\/\//i, '')
  .replace(/^www\./i, '')
  .replace(/\/$/, '');

/**
 * @returns {{ handlers: Object, tip: React.ReactNode, hide: () => void }}
 *   `handlers` go on the element, `tip` is rendered beside it.
 */
export function useLinkTip(title, url) {
  const [anchor, setAnchor] = useState(null);
  const show = (e) => setAnchor(e.currentTarget.getBoundingClientRect());
  const hide = () => setAnchor(null);

  const handlers = {
    onPointerEnter: show,
    onPointerLeave: hide,
    onPointerDown: hide,
    onFocus: (e) => { if (e.currentTarget.matches(':focus-visible')) show(e); },
    onBlur: hide,
    onKeyDown: (e) => { if (e.key === 'Escape') hide(); },
  };

  const tip = anchor && (
    <Popup anchor={anchor} className="um-linktip">
      <span className="um-linktip__title">{title}</span>
      {url ? <span className="um-linktip__url">{readableUrl(url)}</span> : null}
    </Popup>
  );

  return { handlers, tip, hide };
}
