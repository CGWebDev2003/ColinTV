import { memo, type ReactElement, type ReactNode } from 'react';
import type { Channel } from '../../../shared/types';
import { ChannelLogo } from '../ChannelLogo/ChannelLogo';
import styles from './ChannelRow.module.css';

export interface ChannelRowProps {
  channel: Channel;
  active: boolean;
  onPlay: (id: string) => void;
  /** Zweite Zeile (z. B. laufende Sendung) */
  detail?: ReactNode;
  /** Aktionen rechts (z. B. Favoriten-Stern) */
  actions?: ReactNode;
}

export const ChannelRow = memo(function ChannelRow({ channel, active, onPlay, detail, actions }: ChannelRowProps): ReactElement {
  return (
    <li className={styles.row} data-active={active} data-offline={channel.status === 'offline'} data-channel-id={channel.id}>
      <button type="button" className={styles.main} onClick={() => onPlay(channel.id)} aria-current={active ? 'true' : undefined}>
        <span className={styles.number}>{channel.number}</span>
        <ChannelLogo name={channel.name} logo={channel.logo} />
        <span className={styles.text}>
          <span className={styles.name}>
            <span className={styles.nameText}>{channel.name}</span>
            {channel.status === 'offline' && <span className={styles.badge}>Offline</span>}
          </span>
          {detail ?? <span className={styles.group}>{channel.group || 'Ohne Kategorie'}</span>}
        </span>
      </button>
      {actions && <span className={styles.actions}>{actions}</span>}
    </li>
  );
});
