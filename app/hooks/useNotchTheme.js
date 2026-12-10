import { useEffect } from "react";
import { ACCENT_COLORS } from "../constants/accents";
import { writeNotchTheme } from "../utilities/notchMirrors";

/**
 * Keeps the notch on other websites in step with the app: same accent, same
 * light or dark. The app resolves "Auto" (sunrise and sunset); the notch only
 * ever sees the answer.
 *
 * Mount once at App level. No-op outside the extension.
 */
export const useNotchTheme = (isDark, accentName) => {
  useEffect(() => {
    const a = ACCENT_COLORS.find((c) => c.name === accentName) || ACCENT_COLORS[0];
    writeNotchTheme({
      dark: isDark,
      accent: isDark ? a.darkHex ?? a.hex : a.hex,
      fg: isDark ? a.darkFg ?? a.fg : a.fg,
    });
  }, [isDark, accentName]);
};
