import type { ReactElement, ReactNode } from 'react';
import wordmark from '../../assets/wordmark.webp';
import { IconButton } from '../IconButton/IconButton';
import styles from './TopBar.module.css';

export interface TopBarProps {
  onOpenGuide: () => void;
  onOpenSettings: () => void;
  children?: ReactNode;
}

export function TopBar({ onOpenGuide, onOpenSettings, children }: TopBarProps): ReactElement {
  return (
    <header className={styles.topBar}>
      <img className={styles.wordmark} src={wordmark} alt="ColinTV" width={720} height={236} draggable={false} />
      <div className={styles.center}>{children}</div>
      <nav className={styles.actions} aria-label="Hauptnavigation">
        <IconButton icon="guide" label="Programm (G)" onClick={onOpenGuide} />
        <IconButton icon="settings" label="Einstellungen" onClick={onOpenSettings} />
      </nav>
    </header>
  );
}
