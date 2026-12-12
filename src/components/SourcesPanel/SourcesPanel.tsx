import { useState, type FormEvent, type ReactElement } from 'react';
import type { ImportResult, Source } from '../../../shared/types';
import { formatDateTime } from '../../lib/time';
import { useApp } from '../../state/AppState';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';
import { TextField } from '../TextField/TextField';
import styles from './SourcesPanel.module.css';

function describeResult(result: ImportResult): string {
  return `${result.added} neue Sender importiert${result.removed ? `, ${result.removed} entfernt` : ''}.`;
}

interface SourceCounts {
  channels: number;
  /** Sender mit mindestens einer Ausweich-Adresse (#COLINTV-FALLBACK) */
  withFallbacks: number;
}

function SourceCard({ source, count }: { source: Source; count: SourceCounts }): ReactElement {
  const { notify } = useApp();
  const [reloading, setReloading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);

  const reload = async (): Promise<void> => {
    setReloading(true);
    const result = await window.colintv.sources.reload(source.id);
    setReloading(false);
    if (result.ok) notify('success', `${source.name}: ${describeResult(result)}`);
    else notify('error', `${source.name}: ${result.error ?? 'Unbekannter Fehler'}`);
  };

  const remove = async (): Promise<void> => {
    if (!confirming) {
      setConfirming(true);
      window.setTimeout(() => setConfirming(false), 4000);
      return;
    }
    setRemoving(true);
    await window.colintv.sources.remove(source.id);
    notify('info', `${source.name} wurde entfernt.`);
  };

  return (
    <li className={styles.card}>
      <span className={styles.kind}>
        <Icon name={source.kind === 'url' ? 'link' : 'file'} />
      </span>
      <div className={styles.info}>
        <p className={styles.name}>{source.name}</p>
        <p className={styles.location}>{source.location}</p>
        {source.lastError ? (
          <p className={styles.error}>
            <Icon name="alert" size="sm" /> {source.lastError}
          </p>
        ) : (
          <p className={styles.meta}>
            {count.channels} Sender
            {count.withFallbacks > 0 && ` · ${count.withFallbacks} mit Ausweich-Adressen`}
            {source.lastLoadedAt ? ` · geladen am ${formatDateTime(source.lastLoadedAt)}` : ' · wird geladen …'}
          </p>
        )}
      </div>
      <div className={styles.actions}>
        <IconButton icon="refresh" label="Neu laden" loading={reloading} onClick={() => void reload()} />
        <Button variant="danger" size="sm" icon="trash" loading={removing} onClick={() => void remove()}>
          {confirming ? 'Wirklich?' : 'Entfernen'}
        </Button>
      </div>
    </li>
  );
}

export function SourcesPanel(): ReactElement {
  const { snapshot, notify } = useApp();
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!url.trim()) {
      setError('Bitte eine Adresse eingeben.');
      return;
    }
    setAdding(true);
    setError(null);
    const result = await window.colintv.sources.addUrl(url.trim(), name.trim());
    setAdding(false);
    if (result.ok) {
      notify('success', describeResult(result));
      setUrl('');
      setName('');
    } else {
      setError(result.error);
    }
  };

  const pickFile = async (): Promise<void> => {
    setPicking(true);
    const result = await window.colintv.sources.addFile();
    setPicking(false);
    if (!result) return;
    if (result.ok) notify('success', describeResult(result));
    else notify('error', result.error ?? 'Die Datei konnte nicht importiert werden.');
  };

  const sources = snapshot?.sources ?? [];
  const counts = new Map<string, SourceCounts>();
  for (const c of snapshot?.channels ?? []) {
    const prev = counts.get(c.sourceId) ?? { channels: 0, withFallbacks: 0 };
    counts.set(c.sourceId, { channels: prev.channels + 1, withFallbacks: prev.withFallbacks + (c.fallbacks.length > 0 ? 1 : 0) });
  }

  return (
    <div className={styles.panel}>
      <section className={styles.section}>
        <h3 className={styles.heading}>Playlist hinzufügen</h3>
        <p className={styles.lead}>M3U/M3U8-Playlists per Adresse oder als Datei. Mehrere Quellen werden zu einer Senderliste zusammengeführt.</p>
        <form className={styles.form} onSubmit={(e) => void submit(e)} noValidate>
          <TextField label="Adresse" type="url" inputMode="url" placeholder="https://…/playlist.m3u" value={url} onChange={(e) => setUrl(e.currentTarget.value)} error={error} />
          <TextField label="Name (optional)" placeholder="z. B. Regionalsender" value={name} onChange={(e) => setName(e.currentTarget.value)} />
          <div className={styles.formActions}>
            <Button type="submit" variant="primary" icon="plus" loading={adding}>
              Hinzufügen
            </Button>
            <Button icon="file" loading={picking} onClick={() => void pickFile()}>
              Datei wählen …
            </Button>
          </div>
        </form>
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Quellen</h3>
        {sources.length === 0 ? (
          <p className={styles.lead}>Noch keine Quellen.</p>
        ) : (
          <ul className={styles.cards}>
            {sources.map((s) => (
              <SourceCard key={s.id} source={s} count={counts.get(s.id) ?? { channels: 0, withFallbacks: 0 }} />
            ))}
          </ul>
        )}
        <p className={styles.note}>
          <Icon name="info" size="sm" /> Einträge, deren Stream direkt auf eine IP-Adresse zeigt, werden beim Import ausgeblendet – das sind meist keine legalen Free-TV-Angebote.
        </p>
      </section>
    </div>
  );
}
