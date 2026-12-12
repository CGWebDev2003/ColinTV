import { lazy, Suspense, type ReactElement } from 'react';
import { ChannelList } from './components/ChannelList/ChannelList';
import { ListSwitcher } from './components/ListSwitcher/ListSwitcher';
import { Osd } from './components/Osd/Osd';
import { Player } from './components/Player/Player';
import { Spinner } from './components/Spinner/Spinner';
import { Toasts } from './components/Toasts/Toasts';
import { TopBar } from './components/TopBar/TopBar';
import { useFullscreen } from './hooks/useFullscreen';
import { useKeyboard } from './hooks/useKeyboard';
import { AppProvider, useApp } from './state/AppState';
import { EpgProvider } from './state/EpgState';
import { OsdProvider } from './state/OsdState';
import wordmark from './assets/wordmark.webp';
import styles from './App.module.css';

const Settings = lazy(() => import('./components/Settings/Settings'));
const Guide = lazy(() => import('./components/Guide/Guide'));

function Shell(): ReactElement {
  const { snapshot, view, setView } = useApp();
  const fullscreen = useFullscreen();
  useKeyboard({ isFullscreen: fullscreen.isFullscreen, toggleFullscreen: fullscreen.toggle, exitFullscreen: fullscreen.exit });

  if (!snapshot) {
    return (
      <div className={styles.splash}>
        <img className={styles.splashLogo} src={wordmark} alt="ColinTV" width={720} height={236} />
        <Spinner size="lg" label="ColinTV startet" />
      </div>
    );
  }

  return (
    <div className={styles.app} data-fullscreen={fullscreen.isFullscreen}>
      <div className={styles.background} inert={view !== 'tv'}>
        {!fullscreen.isFullscreen && (
          <TopBar onOpenGuide={() => setView('guide')} onOpenSettings={() => setView('settings')}>
            <ListSwitcher />
          </TopBar>
        )}
        <main className={styles.stage}>
          <div className={styles.playerArea}>
            <Player isFullscreen={fullscreen.isFullscreen} onToggleFullscreen={fullscreen.toggle} />
            <Osd />
          </div>
          {!fullscreen.isFullscreen && (
            <aside className={styles.sidebar}>
              <ChannelList />
            </aside>
          )}
        </main>
      </div>
      {view === 'guide' && (
        <Suspense fallback={null}>
          <Guide onClose={() => setView('tv')} />
        </Suspense>
      )}
      {view === 'settings' && (
        <Suspense fallback={null}>
          <Settings onClose={() => setView('tv')} />
        </Suspense>
      )}
      <Toasts />
    </div>
  );
}

export function App(): ReactElement {
  return (
    <OsdProvider>
      <AppProvider>
        <EpgProvider>
          <Shell />
        </EpgProvider>
      </AppProvider>
    </OsdProvider>
  );
}
