import type { ReactElement } from 'react';
import { useApp } from '../../state/AppState';
import { Icon } from '../Icon/Icon';
import styles from './Toasts.module.css';

const ICONS = { info: 'info', success: 'check', error: 'alert' } as const;

export function Toasts(): ReactElement {
  const { toasts, dismissToast } = useApp();
  return (
    <div className={styles.toasts} aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} type="button" className={`${styles.toast} ${styles[t.kind]}`} onClick={() => dismissToast(t.id)}>
          <Icon name={ICONS[t.kind]} size="sm" />
          <span className={styles.text}>{t.text}</span>
        </button>
      ))}
    </div>
  );
}
