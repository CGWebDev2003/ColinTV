import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactElement } from 'react';
import type { Channel } from '../../../shared/types';
import { useApp } from '../../state/AppState';
import { Icon } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';
import styles from './FavoriteMenu.module.css';

export interface FavoriteMenuProps {
  channel: Channel;
}

/** Stern-Button einer Senderzeile mit Menü zum Zuordnen zu Favoritenlisten. */
export function FavoriteMenu({ channel }: FavoriteMenuProps): ReactElement {
  const { snapshot, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const lists = snapshot?.favorites ?? [];
  const isFavorite = lists.some((l) => l.channelIds.includes(channel.id));

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent): void => {
      if (e.target instanceof Node && !rootRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const close = (): void => setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const onStar = async (): Promise<void> => {
    if (lists.length > 0) {
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) {
        // Fest am Fenster positionieren, damit die scrollende Liste das Menü nicht abschneidet.
        const openUp = rect.bottom > window.innerHeight * 0.6;
        setMenuStyle({
          '--menu-right': `${Math.max(window.innerWidth - rect.right, 8)}px`,
          '--menu-top': openUp ? 'auto' : `${rect.bottom + 4}px`,
          '--menu-bottom': openUp ? `${window.innerHeight - rect.top + 4}px` : 'auto',
        });
      }
      setOpen((o) => !o);
      return;
    }
    setBusy(true);
    const list = await window.colintv.favorites.create('Favoriten');
    await window.colintv.favorites.toggle(list.id, channel.id);
    setBusy(false);
    notify('success', `${channel.name} ist jetzt in „Favoriten“.`);
  };

  const createList = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const list = await window.colintv.favorites.create(name);
    await window.colintv.favorites.toggle(list.id, channel.id);
    setNewName('');
  };

  return (
    <div className={styles.root} ref={rootRef}>
      <IconButton
        icon="star"
        filled={isFavorite}
        pressed={isFavorite}
        loading={busy}
        label={isFavorite ? `${channel.name}: Favoritenlisten bearbeiten` : `${channel.name} zu Favoriten hinzufügen`}
        aria-haspopup={lists.length > 0 ? 'menu' : undefined}
        aria-expanded={lists.length > 0 ? open : undefined}
        aria-controls={open ? menuId : undefined}
        onClick={() => void onStar()}
      />
      {open && (
        <div id={menuId} className={styles.menu} style={menuStyle} role="menu" aria-label="Favoritenlisten">
          {lists.map((l) => {
            const checked = l.channelIds.includes(channel.id);
            return (
              <button
                key={l.id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={checked}
                className={styles.item}
                onClick={() => void window.colintv.favorites.toggle(l.id, channel.id)}
              >
                <span className={styles.check}>{checked && <Icon name="check" size="sm" />}</span>
                <span className={styles.itemLabel}>{l.name}</span>
              </button>
            );
          })}
          <form className={styles.create} onSubmit={(e) => void createList(e)}>
            <input
              className={styles.input}
              placeholder="Neue Liste …"
              aria-label="Name der neuen Favoritenliste"
              value={newName}
              maxLength={60}
              onChange={(e) => setNewName(e.currentTarget.value)}
            />
            <IconButton type="submit" icon="plus" label="Liste anlegen" disabled={!newName.trim()} />
          </form>
        </div>
      )}
    </div>
  );
}
