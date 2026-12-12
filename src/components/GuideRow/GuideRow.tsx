import { memo, type ReactElement } from 'react';
import type { Channel, Programme } from '../../../shared/types';
import { blockLayout } from '../../lib/guide';
import { formatTime } from '../../lib/time';
import { ChannelLogo } from '../ChannelLogo/ChannelLogo';
import styles from './GuideRow.module.css';

export interface GuideRowProps {
  index: number;
  channel: Channel;
  programmes: readonly Programme[];
  from: number;
  to: number;
  now: number;
  active: boolean;
  onPlay: (id: string) => void;
  onSelect: (channel: Channel, programme: Programme) => void;
}

export const GuideRow = memo(function GuideRow({ index, channel, programmes, from, to, now, active, onPlay, onSelect }: GuideRowProps): ReactElement {
  return (
    <div className={styles.row} style={{ '--index': index }} data-guide-row={channel.id} data-active={active}>
      <button type="button" className={styles.channel} onClick={() => onPlay(channel.id)} aria-label={`Platz ${channel.number}: ${channel.name} einschalten`}>
        <span className={styles.number}>{channel.number}</span>
        <ChannelLogo name={channel.name} logo={channel.logo} size="sm" />
        <span className={styles.name}>{channel.name}</span>
      </button>
      <div className={styles.track}>
        {programmes.length === 0 && <span className={styles.empty}>Keine Programmdaten</span>}
        {programmes.map((p, i) => {
          const layout = blockLayout(p, from, to);
          if (!layout) return null;
          const running = p.start <= now && now < p.stop;
          return (
            <button
              key={p.start}
              type="button"
              className={styles.block}
              style={{ '--offset': layout.offset, '--duration': layout.duration }}
              data-row={index}
              data-index={i}
              data-start={p.start}
              data-stop={p.stop}
              data-now={running}
              data-past={p.stop <= now}
              aria-label={`${formatTime(p.start)} bis ${formatTime(p.stop)}: ${p.title}`}
              onClick={() => onSelect(channel, p)}
            >
              <span className={styles.inner}>
                <span className={styles.title}>{p.title}</span>
                <span className={styles.time}>
                  {formatTime(p.start)} – {formatTime(p.stop)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
});
