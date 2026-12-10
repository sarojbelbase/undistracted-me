import { useEffect } from "react";
import { resolveAccentFg, resolveAccentHex } from "../constants/accents";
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
    writeNotchTheme({
      dark: isDark,
      accent: resolveAccentHex(accentName, isDark),
      fg: resolveAccentFg(accentName, isDark),
    });
  }, [isDark, accentName]);
};
