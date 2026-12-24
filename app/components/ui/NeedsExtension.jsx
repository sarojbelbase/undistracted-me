/**
 * What the website and phones say about a thing that only the extension can do.
 * Nothing here shows inside the extension.
 *
 * NeedsExtension  the box above a page, a list or a step
 * GetExtension    its button on its own, for a page that has its own words
 *
 * The words come from the feature: `tab.elsewhere` in a Settings copy file.
 */
import { ArrowUpRight, PuzzleFill } from '../../icons';
import { EXTENSION } from '../../constants/copy';
import { CURRENT_PLATFORM, PLATFORMS } from '../../constants/env';
import { CHROME_STORE_URL, FIREFOX_ADDONS_URL } from '../../constants/urls';
import { isExtension } from '../../utilities/isExtension';
import '../../styles/_needs-extension.scss';

const onPhone = CURRENT_PLATFORM === PLATFORMS.PHONE;

const storeUrl = () =>
  (/firefox/i.test(globalThis.navigator?.userAgent ?? '') ? FIREFOX_ADDONS_URL : CHROME_STORE_URL);

/** The store for this browser. A phone has none, so there it says where to go. */
export const GetExtension = ({ variant = 'primary', size = 'md' }) => (onPhone ? (
  <p className="um-needs__phone">{EXTENSION.onPhone}</p>
) : (
  <a className={`um-btn um-btn--${variant} um-btn--${size}`} href={storeUrl()} target="_blank" rel="noopener noreferrer">
    {EXTENSION.get} <ArrowUpRight size={11} aria-hidden="true" />
  </a>
));

/** @param {{ title: string, text: string, anchor?: string }} props `anchor` lets Settings search land here. */
export const NeedsExtension = ({ title, text, anchor }) => {
  if (isExtension()) return null;
  return (
    <aside className="um-needs" aria-label={title} data-setting={anchor}>
      <span className="um-needs__icon" aria-hidden="true"><PuzzleFill size={16} /></span>
      <div className="um-needs__text">
        <p className="um-needs__title">{title}</p>
        <p className="um-needs__why">{onPhone ? `${text} ${EXTENSION.onPhone}` : text}</p>
      </div>
      {!onPhone && <GetExtension variant="secondary" size="sm" />}
    </aside>
  );
};
