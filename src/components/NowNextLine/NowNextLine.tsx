import type { ReactElement } from 'react';
import type { NowNext } from '../../../shared/types';
import { minutesLeft, progressOf } from '../../lib/epg';
import { formatTime } from '../../lib/time';
import styles from './NowNextLine.module.css';

export interface NowNextLineProps {
  data: NowNext;
  now: number;
  /** `osd`: größere Schrift und Zeitangaben für das Einblend-OSD. */
  variant?: 'list' | 'osd';
}

/** Laufende Sendung mit Fortschrittsbalken und die Sendung danach. */
export function NowNextLine({ data, now, variant = 'list' }: NowNextLineProps): ReactElement {
  const current = data.now;
  const progress = current ? progressOf(current, now) : 0;
  return (
    <span className={styles.nowNext} data-variant={variant}>
      {current ? (
        <>
          <span className={styles.now}>
            {variant === 'osd' && (
              <span className={styles.time}>
                {formatTime(current.start)} – {formatTime(current.stop)}
              </span>
            )}
            <span className={styles.title}>{current.title}</span>
            <span className={styles.left}>noch {minutesLeft(current, now)} Min.</span>
          </span>
          <span
            className={styles.track}
            role="progressbar"
            aria-label={`Fortschritt von ${current.title}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <span className={styles.bar} style={{ '--progress': progress }} />
          </span>
        </>
      ) : null}
      {data.next && (
        <span className={styles.next}>
          {current ? 'Danach' : 'Ab'} {formatTime(data.next.start)} · {data.next.title}
        </span>
      )}
    </span>
  );
}
