import { useCallback, useMemo, useState, type FormEvent, type ReactElement } from 'react';
import type { Channel, FavoriteList } from '../../../shared/types';
import { useDragSort } from '../../hooks/useDragSort';
import { dropIndex, type DropPlace } from '../../lib/reorder';
import { useApp } from '../../state/AppState';
import { Button } from '../Button/Button';
import { ChannelLogo } from '../ChannelLogo/ChannelLogo';
import { FilterChips } from '../FilterChips/FilterChips';
import { IconButton } from '../IconButton/IconButton';
import { SortableRow } from '../SortableRow/SortableRow';
import { TextField } from '../TextField/TextField';
import styles from './FavoritesPanel.module.css';

const SEARCH_LIMIT = 8;

function CreateListForm({ onCreated }: { onCreated: (list: FavoriteList) => void }): ReactElement {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setBusy(true);
    try {
      onCreated(await window.colintv.favorites.create(name.trim() || 'Favoriten'));
      setName('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className={styles.createForm} onSubmit={(e) => void submit(e)}>
      <TextField label="Neue Liste" placeholder="z. B. Nachrichten" maxLength={60} value={name} onChange={(e) => setName(e.currentTarget.value)} />
      <Button type="submit" variant="primary" icon="plus" loading={busy}>
        Anlegen
      </Button>
    </form>
  );
}

function ListHeader({ list }: { list: FavoriteList }): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const commit = (): void => {
    if (draft === null) return;
    const name = draft.trim();
    setDraft(null);
    if (name && name !== list.name) void window.colintv.favorites.rename(list.id, name);
  };
  return (
    <div className={styles.listHeader}>
      <TextField
        label="Name der Liste"
        maxLength={60}
        value={draft ?? list.name}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
        }}
      />
      {confirming ? (
        <div className={styles.confirm}>
          <Button variant="danger" icon="trash" onClick={() => void window.colintv.favorites.remove(list.id)}>
            Wirklich löschen?
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            Abbrechen
          </Button>
        </div>
      ) : (
        <Button variant="ghost" icon="trash" onClick={() => setConfirming(true)}>
          Liste löschen
        </Button>
      )}
    </div>
  );
}

function ChannelPicker({ list, channels }: { list: FavoriteList; channels: Channel[] }): ReactElement {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const results = q ? channels.filter((c) => !c.hidden && !list.channelIds.includes(c.id) && (c.name.toLowerCase().includes(q) || String(c.number) === q)).slice(0, SEARCH_LIMIT) : [];
  return (
    <div className={styles.picker}>
      <TextField label="Sender hinzufügen" type="search" placeholder="Sendername oder Platz" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
      {q && results.length === 0 && <p className={styles.note}>Kein passender Sender.</p>}
      {results.length > 0 && (
        <ul className={styles.results} aria-label="Suchergebnisse">
          {results.map((c) => (
            <li key={c.id} className={styles.result}>
              <span className={styles.position}>{c.number}</span>
              <ChannelLogo name={c.name} logo={c.logo} size="sm" />
              <span className={styles.name}>{c.name}</span>
              <IconButton icon="plus" label={`${c.name} zu „${list.name}“ hinzufügen`} onClick={() => void window.colintv.favorites.toggle(list.id, c.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ListChannels({ list, byId }: { list: FavoriteList; byId: Map<string, Channel> }): ReactElement {
  const onDrop = useCallback(
    (draggedId: string, targetId: string, place: DropPlace) => {
      const index = dropIndex(list.channelIds, draggedId, targetId, place);
      if (index >= 0) void window.colintv.favorites.move(list.id, draggedId, index);
    },
    [list],
  );
  const drag = useDragSort(onDrop);
  const entries = list.channelIds.flatMap((id) => {
    const channel = byId.get(id);
    return channel ? [channel] : [];
  });
  if (entries.length === 0) return <p className={styles.note}>Diese Liste ist noch leer. Füge Sender über die Suche oder den Stern in der Senderliste hinzu.</p>;
  return (
    <ol className={styles.rows} aria-label={`Sender in ${list.name}`}>
      {entries.map((c, i) => (
        <SortableRow
          key={c.id}
          id={c.id}
          name={c.name}
          drag={drag}
          dimmed={c.hidden}
          onNudge={(delta) => {
            const index = i + delta;
            if (index >= 0 && index < entries.length) void window.colintv.favorites.move(list.id, c.id, index);
          }}
          actions={<IconButton icon="close" label={`${c.name} aus „${list.name}“ entfernen`} onClick={() => void window.colintv.favorites.toggle(list.id, c.id)} />}
        >
          <span className={styles.position}>{i + 1}</span>
          <ChannelLogo name={c.name} logo={c.logo} size="sm" />
          <span className={styles.name}>{c.name}</span>
        </SortableRow>
      ))}
    </ol>
  );
}

export function FavoritesPanel(): ReactElement {
  const { snapshot } = useApp();
  const lists = useMemo(() => snapshot?.favorites ?? [], [snapshot]);
  const channels = useMemo(() => snapshot?.channels ?? [], [snapshot]);
  const byId = useMemo(() => new Map(channels.map((c) => [c.id, c])), [channels]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = lists.find((l) => l.id === selectedId) ?? lists[0];

  return (
    <div className={styles.panel}>
      <p className={styles.lead}>Favoritenlisten erscheinen über der Senderliste. Beim Umschalten mit ↑/↓ bleibst du in der gewählten Liste.</p>
      <CreateListForm onCreated={(list) => setSelectedId(list.id)} />
      {selected ? (
        <>
          <FilterChips label="Listen" value={selected.id} onChange={setSelectedId} options={lists.map((l) => ({ id: l.id, label: l.name, count: l.channelIds.length }))} />
          <section className={styles.list} aria-label={selected.name}>
            <ListHeader key={selected.id} list={selected} />
            <ListChannels list={selected} byId={byId} />
            <ChannelPicker key={`pick-${selected.id}`} list={selected} channels={channels} />
          </section>
        </>
      ) : (
        <p className={styles.note}>Noch keine Favoritenliste. Lege oben eine an oder tippe in der Senderliste auf den Stern.</p>
      )}
    </div>
  );
}
