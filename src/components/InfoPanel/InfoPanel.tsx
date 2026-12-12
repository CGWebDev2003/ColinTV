import type { ReactElement } from 'react';
import { useApp } from '../../state/AppState';
import { FilterChips, type FilterOption } from '../FilterChips/FilterChips';
import styles from './InfoPanel.module.css';

type OsdSeconds = '2' | '4' | '6' | '8' | '10';
const OSD_OPTIONS: FilterOption<OsdSeconds>[] = (['2', '4', '6', '8', '10'] as const).map((id) => ({ id, label: `${id} s` }));
const isOsdSeconds = (v: string): v is OsdSeconds => OSD_OPTIONS.some((o) => o.id === v);

const SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: ['↑', '↓'], action: 'Sender wechseln' },
  { keys: ['0 – 9'], action: 'Senderplatz wählen (Enter bestätigt sofort)' },
  { keys: ['Backspace'], action: 'Letzter Sender' },
  { keys: ['F'], action: 'Vollbild' },
  { keys: ['P'], action: 'Miniplayer' },
  { keys: ['M'], action: 'Stumm' },
  { keys: ['+', '−'], action: 'Lautstärke' },
  { keys: ['G'], action: 'Programm' },
  { keys: ['S'], action: 'Senderliste ein- und ausblenden' },
  { keys: ['Esc'], action: 'Zurück' },
];

export function InfoPanel(): ReactElement {
  const { snapshot } = useApp();
  const osd = String(snapshot?.settings.osdSeconds ?? 4);
  return (
    <div className={styles.panel}>
      <section className={styles.section} aria-labelledby="info-osd">
        <h3 id="info-osd" className={styles.heading}>
          Einblendung beim Umschalten
        </h3>
        <FilterChips
          label="Anzeigedauer der Einblendung"
          options={OSD_OPTIONS}
          value={isOsdSeconds(osd) ? osd : '4'}
          onChange={(v) => void window.colintv.settings.update({ osdSeconds: Number(v) })}
        />
      </section>

      <section className={styles.section} aria-labelledby="info-keys">
        <h3 id="info-keys" className={styles.heading}>
          Tastenkürzel
        </h3>
        <dl className={styles.keys}>
          {SHORTCUTS.map((s) => (
            <div key={s.action} className={styles.key}>
              <dt className={styles.keyCaps}>
                {s.keys.map((k) => (
                  <kbd key={k} className={styles.kbd}>
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd>{s.action}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={styles.section} aria-labelledby="info-about">
        <h3 id="info-about" className={styles.heading}>
          Über ColinTV
        </h3>
        <dl className={styles.facts}>
          <dt>Version</dt>
          <dd>{snapshot?.version ?? '–'}</dd>
          <dt>Datenordner</dt>
          <dd className={styles.path}>{snapshot?.dataDir ?? '–'}</dd>
        </dl>
        <p className={styles.text}>
          ColinTV spielt frei verfügbare Livestreams aus M3U-Playlists ab. Alle Daten – Senderliste, Favoriten, Programmdaten und Logos – liegen ausschließlich lokal im Datenordner.
        </p>
      </section>
    </div>
  );
}
