import { BaseWidget } from '../BaseWidget';
import { NowPlaying } from './NowPlaying';

export function SpotifyPlayer({ onRemove, settingsPanel, bgStyle, inkColor, muteColor, btnBg, btnBorder, track, trackAnimKey, spotifyPending, spotifySkipPending, handlePlayPause, handleNext, handlePrev }) {
  return (
    <BaseWidget className="relative p-0 flex flex-col" cardStyle={bgStyle} settingsContent={settingsPanel} settingsTitle="Media" onRemove={onRemove}>
      <NowPlaying
        title={track.title}
        artist={track.artist}
        art={track.albumArt}
        isPlaying={track.isPlaying}
        pending={spotifyPending}
        skipPending={spotifySkipPending}
        onPlayPause={handlePlayPause}
        onPrev={handlePrev}
        onNext={handleNext}
        trackAnimKey={trackAnimKey}
        ink={inkColor} mute={muteColor} btnBg={btnBg} btnBorder={btnBorder}
      />
    </BaseWidget>
  );
}
