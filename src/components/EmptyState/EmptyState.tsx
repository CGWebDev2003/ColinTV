import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from '../Icon/Icon';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  icon: IconName;
  title: string;
  children?: ReactNode;
  /** Kompakt auf kleinen Flächen (z. B. im Player), ab Tablet-Breite normal */
  compact?: boolean;
}

export function EmptyState({ icon, title, children, compact = false }: EmptyStateProps): ReactElement {
  return (
    <div className={`${styles.empty} ${compact ? styles.compact : ''}`}>
      <span className={styles.badge}>
        <Icon name={icon} size="lg" />
      </span>
      <p className={styles.title}>{title}</p>
      {children && <div className={styles.body}>{children}</div>}
    </div>
  );
}
