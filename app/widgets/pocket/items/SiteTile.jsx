import { FaviconIcon } from "../../../components/ui/FaviconIcon";
import { LetterTile } from "../LetterTile";
import { isIpOrLocalHost } from "../utils";

/**
 * SiteTile: the site glyph shown at the start of a link row and in a source
 * line. When the host is a real domain it is the favicon; for IP, localhost and
 * empty hosts it falls back to the
 * LetterTile, which renders a globe for those cases.
 */
export function SiteTile({ url = "", host = "", size = 28 }) {
  if (url && !isIpOrLocalHost(host)) {
    return <FaviconIcon url={url} size={size} />;
  }
  return <LetterTile text={host || ""} size={size} />;
}
