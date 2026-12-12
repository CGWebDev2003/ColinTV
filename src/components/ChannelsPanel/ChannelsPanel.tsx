import { useCallback, useMemo, useState, type ReactElement } from 'react';
import type { Channel } from '../../../shared/types';
import { useDragSort } from '../../hooks/useDragSort';
import { dropPosition, type DropPlace } from '../../lib/reorder';
import { useApp } from '../../state/AppState';
import { ChannelLogo } from '../ChannelLogo/ChannelLogo';
import { FilterChips } from '../FilterChips/FilterChips';
import { IconButton } from '../IconButton/IconButton';
import { SortableRow } from '../SortableRow/SortableRow';
import { TextField } from '../TextField/TextField';
import styles from './ChannelsPanel.module.css';

type Filter = 'all' | 'visible' | 'hidden' | 'offline';

function move(id: string, position: number): void {
  void window.colintv.channels.move(id, position);
}

function NumberInput({ channel, max }: { channel: Channel; max: number }): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (): void => {
    if (draft === null) return;
    const n = Number.parseInt(draft, 10);
    setDraft(null);
    if (Number.isFinite(n) && n !== channel.number) move(channel.id, Math.min(Math.max(n, 1), max));
  };
  return (
    <input
      className={styles.number}
      type="number"
      inputMode="numeric"
      min={1}
      max={max}
      value={draft ?? String(channel.number)}
      aria-label={`Senderplatz von ${channel.name}`}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') {
          e.stopPropagation();
          setDraft(null);
        }
      }}
    />
  );
}

function describe(channel: Channel): string {
  if (channel.hiddenReason === 'ip') return 'Ausgeblendet · Stream über IP-Adresse';
  if (channel.hidden) return 'Ausgeblendet';
  return channel.group || 'Ohne Kategorie';
}

export function ChannelsPanel(): ReactElement {
  const { snapshot } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const channels = useMemo(() => snapshot?.channels ?? [], [snapshot]);
  const numberOf = useMemo(() => new Map(channels.map((c) => [c.id, c.number])), [channels]);

  const onDrop = useCallback(
    (draggedId: string, targetId: string, place: DropPlace) => {
      const from = numberOf.get(draggedId);
      const target = numberOf.get(targetId);
      if (from !== undefined && target !== undefined) move(draggedId, dropPosition(from, target, place));
    },
    [numberOf],
  );
  const drag = useDragSort(onDrop);

  const counts = {
    all: channels.length,
    visible: channels.filter((c) => !c.hidden).length,
    hidden: channels.filter((c) => c.hidden).length,
    offline: channels.filter((c) => c.status === 'offline').length,
  };
  const q = query.trim().toLowerCase();
  const shown = channels.filter((c) => {
    if (filter === 'visible' && c.hidden) return false;
    if (filter === 'hidden' && !c.hidden) return false;
    if (filter === 'offline' && c.status !== 'offline') return false;
    return !q || c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q) || String(c.number) === q;
  });

  return (
    <div className={styles.panel}>
      <p className={styles.lead}>Ziehe Sender am Griff auf einen neuen Platz oder tippe die Wunschnummer ein. Mit Alt + ↑/↓ auf dem Griff geht es auch per Tastatur.</p>
      <div className={styles.toolbar}>
        <TextField label="Suchen" type="search" placeholder="Name, Kategorie oder Platz" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
        <FilterChips
          label="Filter"
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'Alle', count: counts.all },
            { id: 'visible', label: 'Sichtbar', count: counts.visible },
            { id: 'hidden', label: 'Ausgeblendet', count: counts.hidden },
            { id: 'offline', label: 'Offline', count: counts.offline },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <p className={styles.lead}>Keine Sender gefunden.</p>
      ) : (
        <ul className={styles.rows} aria-label="Senderplätze">
          {shown.map((c) => (
            <SortableRow
              key={c.id}
              id={c.id}
              name={c.name}
              drag={drag}
              dimmed={c.hidden}
              onNudge={(delta) => move(c.id, Math.min(Math.max(c.number + delta, 1), channels.length))}
              actions={
                <IconButton
                  icon={c.hidden ? 'eyeOff' : 'eye'}
                  label={c.hidden ? `${c.name} einblenden` : `${c.name} ausblenden`}
                  pressed={c.hidden}
                  onClick={() => void window.colintv.channels.setHidden(c.id, !c.hidden)}
                />
              }
            >
              <NumberInput channel={c} max={channels.length} />
              <span className={styles.logo}>
                <ChannelLogo name={c.name} logo={c.logo} size="sm" />
              </span>
              <span className={styles.text}>
                <span className={styles.name}>{c.name}</span>
                <span className={styles.metaLine}>
                  {c.status === 'offline' && <span className={styles.badge}>Offline</span>}
                  <span className={styles.meta}>{describe(c)}</span>
                </span>
              </span>
            </SortableRow>
          ))}
        </ul>
      )}
    </div>
  );
}
