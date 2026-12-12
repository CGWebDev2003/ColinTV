import { lazy, Suspense, useCallback, useEffect, useState, type ReactElement } from 'react';
import { ChannelList } from './components/ChannelList/ChannelList';
import { ListSwitcher } from './components/ListSwitcher/ListSwitcher';
import { Osd } from './components/Osd/Osd';
import { Player } from './components/Player/Player';
import { Spinner } from './components/Spinner/Spinner';
import { Toasts } from './components/Toasts/Toasts';
import { TopBar } from './components/TopBar/TopBar';
import { useFullscreen } from './hooks/useFullscreen';
import { useKeyboard } from './hooks/useKeyboard';
import { useMiniPlayer } from './hooks/useMiniPlayer';
import { useRemoteHost } from './hooks/useRemoteHost';
import { AppProvider, useApp } from './state/AppState';
import { EpgProvider } from './state/EpgState';
import { OsdProvider } from './state/OsdState';
import wordmark from './assets/wordmark.webp';
import styles from './App.module.css';

const Settings = lazy(() => import('./components/Settings/Settings'));
const Guide = lazy(() => import('./components/Guide/Guide'));
const RemotePairDialog = lazy(() => import('./components/RemotePairDialog/RemotePairDialog'));

const SIDEBAR_ID = 'senderliste';

function Shell(): ReactElement {
  const { snapshot, view, setView, sidebarCollapsed, toggleSidebar } = useApp();
  const fullscreen = useFullscreen();
  const mini = useMiniPlayer();
  // Im Vollbild holt die Maus am linken Rand (oder die Taste S) die Senderliste als Overlay herein.
  const [edgeOpen, setEdgeOpen] = useState(false);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const overlay = fullscreen.isFullscreen;
  const overlayOpen = overlay && edgeOpen;
  // Außerhalb des Vollbilds lässt sich die Senderliste einklappen; der Player nimmt dann die ganze Fläche ein.
  // Im Miniplayer gibt es nur das Bild.
  const collapsed = !overlay && (sidebarCollapsed || mini.isMini);
  const toggleList = useCallback(() => {
    if (overlay) setEdgeOpen((open) => !open);
    else toggleSidebar();
  }, [overlay, toggleSidebar]);
  useKeyboard({
    isFullscreen: fullscreen.isFullscreen,
    toggleFullscreen: fullscreen.toggle,
    exitFullscreen: fullscreen.exit,
    toggleSidebar: toggleList,
    isMini: mini.isMini,
    toggleMini: mini.toggle,
    exitMini: mini.exit,
  });
  useRemoteHost({ isFullscreen: fullscreen.isFullscreen, isMini: mini.isMini });

  useEffect(() => {
    const reset = (): void => setEdgeOpen(false);
    document.addEventListener('fullscreenchange', reset);
    return () => document.removeEventListener('fullscreenchange', reset);
  }, []);

  if (!snapshot) {
    return (
      <div className={styles.splash}>
        <img className={styles.splashLogo} src={wordmark} alt="ColinTV" width={720} height={236} />
        <Spinner size="lg" label="ColinTV startet" />
      </div>
    );
  }

  return (
    <div className={styles.app} data-fullscreen={fullscreen.isFullscreen} data-mini={mini.isMini}>
      <div className={styles.background} inert={view !== 'tv'}>
        {!fullscreen.isFullscreen && !mini.isMini && (
          <TopBar
            onOpenGuide={() => setView('guide')}
            onOpenSettings={() => setView('settings')}
            onOpenRemote={() => setRemoteOpen(true)}
            sidebarOpen={!collapsed}
            onToggleSidebar={toggleList}
            sidebarId={SIDEBAR_ID}
          >
            <ListSwitcher />
          </TopBar>
        )}
        <main className={styles.stage} data-sidebar={collapsed ? 'collapsed' : 'open'}>
          <div className={styles.playerArea}>
            <Player isFullscreen={fullscreen.isFullscreen} onToggleFullscreen={fullscreen.toggle} isMini={mini.isMini} onToggleMini={mini.toggle} />
            <Osd compact={mini.isMini} />
          </div>
          {overlay && <div className={styles.edge} aria-hidden="true" onPointerEnter={() => setEdgeOpen(true)} />}
          <aside
            id={SIDEBAR_ID}
            className={styles.sidebar}
            data-overlay={overlay}
            data-open={overlayOpen}
            hidden={collapsed}
            inert={overlay && !overlayOpen}
            onPointerLeave={() => setEdgeOpen(false)}
          >
            <ChannelList />
          </aside>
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
      {remoteOpen && (
        <Suspense fallback={null}>
          <RemotePairDialog onClose={() => setRemoteOpen(false)} />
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
