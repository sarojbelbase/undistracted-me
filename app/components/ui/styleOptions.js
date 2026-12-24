/**
 * The widget styles as options for a control, each with an icon of its own. The
 * names live in theme/profiles.js, which has no React and is read by the service
 * worker too.
 */
import { StyleGlass, StylePaper, StyleRetro, StyleSolid } from '../../icons';
import { CARD_STYLES } from '../../theme/profiles';

const ICONS = { paper: StylePaper, glass: StyleGlass, retro: StyleRetro, solid: StyleSolid };

export const STYLE_OPTIONS = CARD_STYLES.map(({ id, label }) => ({ value: id, label, Icon: ICONS[id] }));
