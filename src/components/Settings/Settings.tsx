import { useState, type ReactElement } from 'react';
import { ChannelsPanel } from '../ChannelsPanel/ChannelsPanel';
import { EpgPanel } from '../EpgPanel/EpgPanel';
import { FavoritesPanel } from '../FavoritesPanel/FavoritesPanel';
import { IconButton } from '../IconButton/IconButton';
import { Icon, type IconName } from '../Icon/Icon';
import { InfoPanel } from '../InfoPanel/InfoPanel';
import { RemotePanel } from '../RemotePanel/RemotePanel';
import { SourcesPanel } from '../SourcesPanel/SourcesPanel';
import styles from './Settings.module.css';

type Tab = 'channels' | 'favorites' | 'epg' | 'sources' | 'remote' | 'info';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'channels', label: 'Sender', icon: 'list' },
  { id: 'favorites', label: 'Favoriten', icon: 'star' },
  { id: 'epg', label: 'Programm', icon: 'guide' },
  { id: 'sources', label: 'Quellen', icon: 'link' },
  { id: 'remote', label: 'Fernbedienung', icon: 'remote' },
  { id: 'info', label: 'Info', icon: 'info' },
];

export interface SettingsProps {
  onClose: () => void;
}

export default function Settings({ onClose }: SettingsProps): ReactElement {
  const [tab, setTab] = useState<Tab>('channels');
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];
  return (
    <div className={styles.settings} role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <header className={styles.header}>
        <h1 id="settings-title" className={styles.title}>
          Einstellungen
        </h1>
        <IconButton icon="close" label="Schließen (Esc)" onClick={onClose} />
      </header>
      <div className={styles.body}>
        <nav className={styles.nav} aria-label="Bereiche">
          {TABS.map((t) => (
            <button key={t.id} type="button" className={styles.tab} aria-current={t.id === tab ? 'page' : undefined} onClick={() => setTab(t.id)}>
              <Icon name={t.icon} size="sm" />
              {t.label}
            </button>
          ))}
        </nav>
        <div className={styles.content}>
          <h2 className={styles.sectionTitle}>{active?.label}</h2>
          {tab === 'channels' && <ChannelsPanel />}
          {tab === 'favorites' && <FavoritesPanel />}
          {tab === 'epg' && <EpgPanel />}
          {tab === 'sources' && <SourcesPanel />}
          {tab === 'remote' && <RemotePanel />}
          {tab === 'info' && <InfoPanel />}
        </div>
      </div>
    </div>
  );
}
