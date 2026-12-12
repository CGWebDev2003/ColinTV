import type { ReactElement } from 'react';
import { byNumber } from '../../lib/zap';
import { useApp } from '../../state/AppState';
import { useEpg } from '../../state/EpgState';
import { useOsd } from '../../state/OsdState';
import { ChannelLogo } from '../ChannelLogo/ChannelLogo';
import { NowNextLine } from '../NowNextLine/NowNextLine';
import styles from './Osd.module.css';

export interface OsdProps {
  /** Miniplayer: kleinere Einblendung ohne Logo, damit das Bild sichtbar bleibt. */
  compact?: boolean;
}

/** Einblendung beim Umschalten: Platz, Logo, Name, Jetzt und Danach; Zifferneingabe; kurze Hinweise. */
export function Osd({ compact = false }: OsdProps): ReactElement | null {
  const { osd } = useOsd();
  const { snapshot } = useApp();
  const { now, nowNext } = useEpg();
  if (!osd || !snapshot) return null;
  const { content } = osd;

  let body: ReactElement | null = null;
  if (content.kind === 'channel') {
    const channel = snapshot.channels.find((c) => c.id === content.channelId);
    if (channel) {
      const epg = nowNext[channel.id];
      body = (
        <div className={styles.card} data-kind="channel">
          <span className={styles.number}>{channel.number}</span>
          <span className={styles.logo}>
            <ChannelLogo name={channel.name} logo={channel.logo} size="lg" />
          </span>
          <span className={styles.info}>
            <span className={styles.name}>{channel.name}</span>
            {epg ? <NowNextLine data={epg} now={now} variant={compact ? 'list' : 'osd'} /> : <span className={styles.muted}>Keine Programminformationen</span>}
          </span>
        </div>
      );
    }
  } else if (content.kind === 'digits') {
    const target = byNumber(snapshot.channels, Number(content.digits));
    body = (
      <div className={styles.card} data-kind="digits">
        <span className={styles.digits}>
          {content.digits}
          <span className={styles.cursor} aria-hidden="true">
            _
          </span>
        </span>
        <span className={styles.muted}>{target ? target.name : ' '}</span>
      </div>
    );
  } else {
    body = (
      <div className={styles.card} data-kind="message">
        <span className={styles.message}>{content.text}</span>
      </div>
    );
  }

  return (
    <div key={osd.seq} className={styles.osd} data-visible={osd.visible} data-compact={compact} role="status" aria-live="polite" aria-atomic="true">
      {body}
    </div>
  );
}
