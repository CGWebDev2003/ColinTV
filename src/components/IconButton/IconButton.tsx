import type { ButtonHTMLAttributes, ReactElement } from 'react';
import { Icon, type IconName } from '../Icon/Icon';
import { Spinner } from '../Spinner/Spinner';
import styles from './IconButton.module.css';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  label: string;
  variant?: 'ghost' | 'solid' | 'overlay';
  pressed?: boolean;
  filled?: boolean;
  loading?: boolean;
}

export function IconButton({ icon, label, variant = 'ghost', pressed, filled = false, loading = false, disabled, className, type = 'button', ...rest }: IconButtonProps): ReactElement {
  return (
    <button
      type={type}
      className={[styles.iconButton, styles[variant], className ?? ''].join(' ')}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Spinner /> : <Icon name={icon} filled={filled} />}
    </button>
  );
}
