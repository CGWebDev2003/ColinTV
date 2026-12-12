import type { ReactElement } from 'react';
import { useApp } from '../../state/AppState';
import styles from './InfoPanel.module.css';

export function InfoPanel(): ReactElement {
  const { snapshot } = useApp();
  return (
    <div className={styles.panel}>
      <dl className={styles.facts}>
        <dt>Version</dt>
        <dd>{snapshot?.version ?? '–'}</dd>
        <dt>Datenordner</dt>
        <dd className={styles.path}>{snapshot?.dataDir ?? '–'}</dd>
      </dl>
      <p className={styles.text}>
        ColinTV spielt frei verfügbare Livestreams aus M3U-Playlists ab. Alle Daten – Senderliste, Favoriten, Programmdaten und Logos – liegen ausschließlich lokal im Datenordner.
      </p>
    </div>
  );
}
