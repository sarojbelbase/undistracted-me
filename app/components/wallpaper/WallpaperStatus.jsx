/** The quiet pill at the top while a photo is on its way, or did not arrive. */
import { useEffect, useState } from 'react';
import { ExclamationCircleFill, WifiOff } from '../../icons';
import { PANEL, WALLPAPER } from '../../constants/copy';
import { useSettingsStore } from '../../store';
import { THEME_PROFILES } from '../../theme/profiles';
import { retryWallpaper } from '../../utilities/wallpaperFile';
import { Button } from '../ui/Button';
import { LoadBar } from './LoadBar';

const FAILED_FOR_MS = 12_000;

export const WallpaperStatus = ({ url, load, view }) => {
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const { phase, progress = null, offline } = load;
  const failed = phase === 'failed';
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!failed) return undefined;
    const id = setTimeout(() => setSeen(true), FAILED_FOR_MS);
    return () => {
      clearTimeout(id);
      setSeen(false);
    };
  }, [failed]);
  if (failed && seen) return null;

  const focus = view === 'focus';
  const text = failed ? (offline ? WALLPAPER.offlineHint : WALLPAPER.failed) : WALLPAPER[phase];
  const Icon = offline ? WifiOff : ExclamationCircleFill;
  return (
    <div
      className={`um-wallpaper-status${focus ? ' um-wallpaper-status--focus' : ''}`}
      style={focus ? (THEME_PROFILES[cardStyle] ?? THEME_PROFILES.glass).focus : undefined}
    >
      {failed && <Icon size={13} aria-hidden="true" />}
      <span className="um-wallpaper-status__text">
        <span role="status">{text}</span>
        {phase === 'downloading' && progress !== null && (
          <span className="um-wallpaper-status__percent" aria-hidden="true">{progress}%</span>
        )}
      </span>
      {!failed && <LoadBar label={text} progress={phase === 'applying' ? 100 : progress} />}
      {failed && !offline && (
        <Button variant="soft" size="sm" onClick={() => retryWallpaper(url)}>{PANEL.retry}</Button>
      )}
    </div>
  );
};
