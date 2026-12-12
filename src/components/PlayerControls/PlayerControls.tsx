import type { CSSProperties, ReactElement } from 'react';
import type { Channel } from '../../../shared/types';
import { ChannelLogo } from '../ChannelLogo/ChannelLogo';
import { IconButton } from '../IconButton/IconButton';
import styles from './PlayerControls.module.css';

export interface PlayerControlsProps {
  channel: Channel | null;
  volume: number;
  muted: boolean;
  isFullscreen: boolean;
  /** Im Miniplayer ersetzt „Großes Fenster“ die Vollbild-Taste. */
  isMini: boolean;
  hidden: boolean;
  onVolume: (volume: number) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onToggleMini: () => void;
}

export function PlayerControls({
  channel,
  volume,
  muted,
  isFullscreen,
  isMini,
  hidden,
  onVolume,
  onToggleMute,
  onToggleFullscreen,
  onToggleMini,
}: PlayerControlsProps): ReactElement {
  const level = muted ? 0 : volume;
  const sliderStyle: CSSProperties = { '--level': `${Math.round(level * 100)}%` };
  return (
    <div className={styles.controls} data-hidden={hidden}>
      <div className={styles.channel}>
        {channel && (
          <>
            <span className={styles.number}>{channel.number}</span>
            <ChannelLogo name={channel.name} logo={channel.logo} size="sm" />
            <span className={styles.name}>{channel.name}</span>
          </>
        )}
      </div>
      <div className={styles.actions}>
        <IconButton icon={muted || volume === 0 ? 'mute' : 'volume'} label={muted ? 'Ton an (M)' : 'Stumm (M)'} variant="overlay" pressed={muted} onClick={onToggleMute} />
        <input
          className={styles.volume}
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(level * 100)}
          aria-label="Lautstärke"
          style={sliderStyle}
          onChange={(e) => onVolume(Number(e.currentTarget.value) / 100)}
        />
        <IconButton icon={isMini ? 'miniPlayerExit' : 'miniPlayer'} label={isMini ? 'Großes Fenster (P)' : 'Miniplayer (P)'} variant="overlay" onClick={onToggleMini} />
        {!isMini && (
          <IconButton
            icon={isFullscreen ? 'fullscreenExit' : 'fullscreen'}
            label={isFullscreen ? 'Vollbild beenden (F)' : 'Vollbild (F)'}
            variant="overlay"
            onClick={onToggleFullscreen}
          />
        )}
      </div>
    </div>
  );
}
