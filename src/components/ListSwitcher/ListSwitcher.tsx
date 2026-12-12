import type { ReactElement } from 'react';
import { ALL_CHANNELS } from '../../../shared/defaults';
import { useApp } from '../../state/AppState';
import { Icon } from '../Icon/Icon';
import styles from './ListSwitcher.module.css';

/** Umschalter zwischen „Alle Sender“ und den Favoritenlisten. */
export function ListSwitcher(): ReactElement | null {
  const { snapshot, activeList, setActiveList } = useApp();
  const favorites = snapshot?.favorites ?? [];
  if (favorites.length === 0) return null;
  const activeId = activeList?.id ?? ALL_CHANNELS;
  const items = [{ id: ALL_CHANNELS, name: 'Alle Sender' }, ...favorites];
  return (
    <div className={styles.switcher} role="tablist" aria-label="Senderliste wählen">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={item.id === activeId}
          className={styles.chip}
          onClick={() => setActiveList(item.id)}
        >
          {item.id !== ALL_CHANNELS && <Icon name="star" size="sm" filled={item.id === activeId} />}
          <span className={styles.label}>{item.name}</span>
        </button>
      ))}
    </div>
  );
}
