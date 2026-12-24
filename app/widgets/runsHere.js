import { isExtension } from '../utilities/isExtension';

/**
 * False for a widget that does nothing here. `outside` in a widget's config.js
 * says what is left of it on the website and on phones: "part" (some of it),
 * "no" (nothing), or no field when it is the same everywhere. The words for it
 * are in catalog/copy.js under `outside`.
 */
export const runsHere = (widget) => widget.outside !== 'no' || isExtension();
