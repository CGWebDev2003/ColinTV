import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { useHlsPlayer, RETRY_DELAYS_MS, type PlayerPhase } from '../../hooks/useHlsPlayer';
import { useIdle } from '../../hooks/useIdle';
import { useWindowDrag } from '../../hooks/useWindowDrag';
import { useApp } from '../../state/AppState';
import { Button } from '../Button/Button';
import { ChannelLogo } from '../ChannelLogo/ChannelLogo';
import { EmptyState } from '../EmptyState/EmptyState';
import { PlayerControls } from '../PlayerControls/PlayerControls';
import { Spinner } from '../Spinner/Spinner';
import styles from './Player.module.css';

export interface PlayerProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  /** Miniplayer: kleines Fenster über allen anderen, am Bild verschiebbar */
  isMini: boolean;
  onToggleMini: () => void;
  children?: ReactNode;
}

const playerCallbacks = {
  onPlaying: (id: string, url: string): void => void window.colintv.channels.markPlaying(id, url),
  onOffline: (id: string): void => void window.colintv.channels.setStatus(id, 'offline'),
};

/** Text unter dem Spinner: welcher Versuch, und bei mehreren Adressen welche gerade dran ist. */
function connectingMessage(name: string, phase: PlayerPhase, attempt: number, stream: number, streams: number): string {
  const address = streams > 1 ? `Adresse ${stream + 1} von ${streams}` : '';
  if (phase === 'retrying') return `Neuer Versuch ${attempt} von ${RETRY_DELAYS_MS.length}${address ? ` · ${address}` : ''} …`;
  if (stream > 0) return `${name}: ${address} wird versucht …`;
  return `${name} wird geladen …`;
}

export function Player({ isFullscreen, onToggleFullscreen, isMini, onToggleMini, children }: PlayerProps): ReactElement {
  const { current, volume, muted, setVolume, toggleMute, snapshot } = useApp();
  const videoRef = useRef<HTMLVideoElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const idle = useIdle(rootRef);
  const dragging = useWindowDrag(rootRef, isMini);
  const { phase, attempt, stream, streams, retry } = useHlsPlayer(videoRef, current, playerCallbacks);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
  }, [volume, muted]);

  const hideChrome = idle && phase === 'playing';
  const noChannels = snapshot !== null && snapshot.channels.every((c) => c.hidden);

  return (
    <div ref={rootRef} className={styles.player} data-idle={hideChrome} data-phase={phase} data-mini={isMini} data-dragging={dragging}>
      <video ref={videoRef} className={styles.video} playsInline onDoubleClick={isMini ? onToggleMini : onToggleFullscreen} />

      {!current && (
        <div className={styles.overlay}>
          {noChannels ? (
            <EmptyState compact icon="list" title="Noch keine Sender">
              Die Senderliste wird geladen. Weitere Playlists fügst du in den Einstellungen hinzu.
            </EmptyState>
          ) : (
            <EmptyState compact icon="tv" title="Kein Sender ausgewählt">
              Wähle einen Sender aus der Liste.
            </EmptyState>
          )}
        </div>
      )}

      {current && (phase === 'loading' || phase === 'retrying') && (
        <div className={`${styles.overlay} ${styles.connecting}`} role="status">
          <span className={styles.connectingLogo}>
            <ChannelLogo name={current.name} logo={current.logo} size="lg" />
          </span>
          <Spinner size="lg" />
          <p className={styles.message}>{connectingMessage(current.name, phase, attempt, stream, streams)}</p>
        </div>
      )}

      {current && phase === 'offline' && (
        <div className={styles.overlay} role="alert">
          <EmptyState compact icon="alert" title={`${current.name} ist nicht erreichbar`}>
            <span className={styles.detail}>
              {streams > 1 ? `Keine der ${streams} Adressen antwortet. Der Sender wurde als offline markiert.` : 'Der Stream antwortet nicht und wurde als offline markiert.'}
            </span>
            <Button variant="primary" size="sm" icon="refresh" onClick={retry}>
              Erneut versuchen
            </Button>
          </EmptyState>
        </div>
      )}

      <PlayerControls
        channel={current}
        volume={volume}
        muted={muted}
        isFullscreen={isFullscreen}
        isMini={isMini}
        hidden={hideChrome}
        onVolume={setVolume}
        onToggleMute={toggleMute}
        onToggleFullscreen={onToggleFullscreen}
        onToggleMini={onToggleMini}
      />
      {children}
    </div>
  );
}
