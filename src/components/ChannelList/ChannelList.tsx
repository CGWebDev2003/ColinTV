import { useEffect, useRef, type ReactElement } from 'react';
import { useApp } from '../../state/AppState';
import { useEpg } from '../../state/EpgState';
import { ChannelRow } from '../ChannelRow/ChannelRow';
import { EmptyState } from '../EmptyState/EmptyState';
import { FavoriteMenu } from '../FavoriteMenu/FavoriteMenu';
import { NowNextLine } from '../NowNextLine/NowNextLine';
import { Spinner } from '../Spinner/Spinner';
import styles from './ChannelList.module.css';

export function ChannelList(): ReactElement {
  const { snapshot, current, play, list, activeList } = useApp();
  const { now, nowNext } = useEpg();
  const epgFor = (id: string): ReactElement | undefined => {
    const data = nowNext[id];
    return data ? <NowNextLine data={data} now={now} /> : undefined;
  };
  const listRef = useRef<HTMLUListElement>(null);
  const loading = snapshot?.sources.some((s) => s.lastLoadedAt === null && s.lastError === null) ?? true;

  useEffect(() => {
    if (!current) return;
    const row = listRef.current?.querySelector(`[data-channel-id="${CSS.escape(current.id)}"]`);
    row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [current, activeList]);

  let empty: ReactElement | null = null;
  if (list.length === 0) {
    if (activeList) {
      empty = (
        <EmptyState icon="star" title="Liste ist leer">
          Füge Sender über den Stern in „Alle Sender“ hinzu.
        </EmptyState>
      );
    } else if (loading) {
      empty = (
        <div className={styles.loading}>
          <Spinner size="lg" label="Sender werden geladen" />
          <p>Sender werden geladen …</p>
        </div>
      );
    } else {
      empty = (
        <EmptyState icon="list" title="Keine Sender">
          Füge in den Einstellungen eine Playlist hinzu.
        </EmptyState>
      );
    }
  }

  return (
    <section className={styles.list} aria-label="Senderliste">
      <header className={styles.header}>
        <h2 className={styles.title}>{activeList?.name ?? 'Alle Sender'}</h2>
        <span className={styles.count}>{list.length}</span>
      </header>
      {empty ?? (
        <ul ref={listRef} className={styles.rows}>
          {list.map((c) => (
            <ChannelRow
              key={c.id}
              channel={c}
              active={c.id === current?.id}
              onPlay={play}
              detail={epgFor(c.id)}
              actions={<FavoriteMenu channel={c} />}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
