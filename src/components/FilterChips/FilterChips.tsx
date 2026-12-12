import type { ReactElement } from 'react';
import styles from './FilterChips.module.css';

export interface FilterOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export interface FilterChipsProps<T extends string> {
  label: string;
  options: FilterOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Einzeilig und horizontal scrollbar statt umbrechend. */
  scroll?: boolean;
}

export function FilterChips<T extends string>({ label, options, value, onChange, scroll = false }: FilterChipsProps<T>): ReactElement {
  return (
    <div className={styles.chips} role="radiogroup" aria-label={label} data-scroll={scroll}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} className={styles.chip} onClick={() => onChange(o.id)}>
          {o.label}
          {o.count !== undefined && <span className={styles.count}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
