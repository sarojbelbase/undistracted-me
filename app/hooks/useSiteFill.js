/**
 * The fill behind a site's icon, for a tile or a card that is painted with it.
 *
 *   const [fill, onColor] = useSiteFill(url);
 *   <div style={{ backgroundColor: fill }}><FaviconIcon url={url} onColor={onColor} /></div>
 *
 * A site seen before has its fill on the first render, before the icon loads.
 * Null until then and for an icon the browser does not let us read.
 *
 * @since 5.4.0
 */
import { useCallback, useState } from 'react';
import { knownFill } from '../utilities/favicon';

export function useSiteFill(url) {
  const [read, setRead] = useState(null);
  const onColor = useCallback((fill) => setRead({ url, fill }), [url]);
  return [read?.url === url ? read.fill : knownFill(url), onColor];
}
