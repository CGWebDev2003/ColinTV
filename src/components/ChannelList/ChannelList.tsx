import { useEffect, useRef, type ReactElement } from 'react';
import { useApp } from '../../state/AppState';
import { ChannelRow } from '../ChannelRow/ChannelRow';
import { EmptyState } from '../EmptyState/EmptyState';
import { Spinner } from '../Spinner/Spinner';
import styles from './ChannelList.module.css';

export function ChannelList(): ReactElement {
  const { snapshot, current, play } = useApp();
  const listRef = useRef<HTMLUListElement>(null);
  const channels = snapshot?.channels.filter((c) => !c.hidden) ?? [];
  const loading = snapshot?.sources.some((s) => s.lastLoadedAt === null && s.lastError === null) ?? true;

  useEffect(() => {
    if (!current) return;
    const row = listRef.current?.querySelector(`[data-channel-id="${CSS.escape(current.id)}"]`);
    row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [current]);

  return (
    <section className={styles.list} aria-label="Senderliste">
      <header className={styles.header}>
        <h2 className={styles.title}>Alle Sender</h2>
        <span className={styles.count}>{channels.length}</span>
      </header>
      {channels.length === 0 ? (
        loading ? (
          <div className={styles.loading}>
            <Spinner size="lg" label="Sender werden geladen" />
            <p>Sender werden geladen …</p>
          </div>
        ) : (
          <EmptyState icon="list" title="Keine Sender">
            Füge in den Einstellungen eine Playlist hinzu.
          </EmptyState>
        )
      ) : (
        <ul ref={listRef} className={styles.rows}>
          {channels.map((c) => (
            <ChannelRow key={c.id} channel={c} active={c.id === current?.id} onPlay={play} />
          ))}
        </ul>
      )}
    </section>
  );
}
