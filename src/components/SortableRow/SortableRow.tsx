import type { KeyboardEvent, ReactElement, ReactNode } from 'react';
import type { DragSort } from '../../hooks/useDragSort';
import { Icon } from '../Icon/Icon';
import styles from './SortableRow.module.css';

export interface SortableRowProps {
  id: string;
  /** Name für die Beschriftung des Griffs. */
  name: string;
  drag: DragSort;
  /** Alt + ↑/↓ auf dem Griff: um eine Position verschieben. */
  onNudge: (delta: -1 | 1) => void;
  dimmed?: boolean;
  children: ReactNode;
  actions?: ReactNode;
}

/** Listenzeile mit Ziehgriff (Maus) und Alt + Pfeiltasten (Tastatur). */
export function SortableRow({ id, name, drag, onNudge, dimmed = false, children, actions }: SortableRowProps): ReactElement {
  const place = drag.indicator?.id === id ? drag.indicator.place : undefined;
  const onKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    onNudge(e.key === 'ArrowUp' ? -1 : 1);
  };
  return (
    <li className={styles.row} data-row-id={id} data-drop={place} data-dragging={drag.draggingId === id} data-dimmed={dimmed} {...drag.rowProps(id)}>
      <button type="button" className={styles.handle} aria-label={`${name} verschieben (Alt + Pfeiltasten)`} title="Ziehen zum Verschieben" onKeyDown={onKey} {...drag.handleProps(id)}>
        <Icon name="drag" />
      </button>
      <div className={styles.content}>{children}</div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </li>
  );
}
