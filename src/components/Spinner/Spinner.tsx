import type { ReactElement } from 'react';
import styles from './Spinner.module.css';

export interface SpinnerProps {
  size?: 'sm' | 'lg';
  label?: string;
}

export function Spinner({ size = 'sm', label }: SpinnerProps): ReactElement {
  return (
    <span className={`${styles.spinner} ${styles[size]}`} role={label ? 'status' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
  );
}
