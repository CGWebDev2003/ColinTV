import { useId, useState, type KeyboardEvent, type ReactElement } from 'react';
import { logoUrl } from '../../../shared/logo';
import type { Channel, Programme } from '../../../shared/types';
import { minutesLeft, progressOf } from '../../lib/epg';
import { formatDay, formatTime } from '../../lib/time';
import { Button } from '../Button/Button';
import { ChannelLogo } from '../ChannelLogo/ChannelLogo';
import { IconButton } from '../IconButton/IconButton';
import styles from './ProgrammeDetails.module.css';

export interface ProgrammeDetailsProps {
  channel: Channel;
  programme: Programme;
  now: number;
  onPlay: () => void;
  onClose: () => void;
}

export function ProgrammeDetails({ channel, programme: p, now, onPlay, onClose }: ProgrammeDetailsProps): ReactElement {
  const titleId = useId();
  const running = p.start <= now && now < p.stop;
  const [imageFailed, setImageFailed] = useState(false);
  const image = p.icon && !imageFailed ? logoUrl(p.icon) : null;
  const duration = Math.round((p.stop - p.start) / 60_000);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    onClose();
  };
  return (
    <div className={styles.backdrop} onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={onKeyDown}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className={styles.header}>
          <span className={styles.channel}>
            <ChannelLogo name={channel.name} logo={channel.logo} size="sm" />
            <span className={styles.channelName}>
              {channel.number} · {channel.name}
            </span>
          </span>
          <IconButton icon="close" label="Schließen (Esc)" onClick={onClose} />
        </header>
        <div className={styles.body}>
          {image && <img className={styles.image} src={image} alt="" width={320} height={180} loading="lazy" onError={() => setImageFailed(true)} />}
          <h2 id={titleId} className={styles.title}>
            {p.title}
          </h2>
          {p.subTitle && <p className={styles.subTitle}>{p.subTitle}</p>}
          <p className={styles.meta}>
            {formatDay(p.start)} · {formatTime(p.start)} – {formatTime(p.stop)} · {duration} Min.
            {p.category && ` · ${p.category}`}
            {p.episode && ` · ${p.episode}`}
          </p>
          {running && (
            <div className={styles.live}>
              <span className={styles.track}>
                <span className={styles.bar} style={{ '--progress': progressOf(p, now) }} />
              </span>
              <span className={styles.left}>läuft · noch {minutesLeft(p, now)} Min.</span>
            </div>
          )}
          {p.desc ? <p className={styles.desc}>{p.desc}</p> : <p className={styles.descEmpty}>Keine Beschreibung vorhanden.</p>}
        </div>
        <footer className={styles.footer}>
          <Button variant="primary" icon="play" autoFocus onClick={onPlay}>
            Sender einschalten
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Schließen
          </Button>
        </footer>
      </div>
    </div>
  );
}
