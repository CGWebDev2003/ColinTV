import type { ReactElement, ReactNode } from 'react';
import wordmark from '../../assets/wordmark.webp';
import { IconButton } from '../IconButton/IconButton';
import styles from './TopBar.module.css';

export interface TopBarProps {
  onOpenGuide: () => void;
  onOpenSettings: () => void;
  /** Handy als Fernbedienung koppeln */
  onOpenRemote: () => void;
  /** Ist die Senderliste sichtbar? */
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  /** id der Senderliste für aria-controls */
  sidebarId: string;
  children?: ReactNode;
}

export function TopBar({ onOpenGuide, onOpenSettings, onOpenRemote, sidebarOpen, onToggleSidebar, sidebarId, children }: TopBarProps): ReactElement {
  return (
    <header className={styles.topBar}>
      <IconButton
        icon="sidebar"
        label={sidebarOpen ? 'Senderliste ausblenden (S)' : 'Senderliste einblenden (S)'}
        aria-expanded={sidebarOpen}
        aria-controls={sidebarId}
        onClick={onToggleSidebar}
      />
      <img className={styles.wordmark} src={wordmark} alt="ColinTV" width={720} height={236} draggable={false} />
      <div className={styles.center}>{children}</div>
      <nav className={styles.actions} aria-label="Hauptnavigation">
        <IconButton icon="remote" label="Handy als Fernbedienung" onClick={onOpenRemote} />
        <IconButton icon="guide" label="Programm (G)" onClick={onOpenGuide} />
        <IconButton icon="settings" label="Einstellungen" onClick={onOpenSettings} />
      </nav>
    </header>
  );
}
