import { screen, type BrowserWindow } from 'electron';
import type { WindowBounds } from '../../shared/types';
import { MAIN_MIN_SIZE } from '../window';
import { defaultMiniBounds, fitMiniBounds, MINI_MIN_CONTENT, type Size } from './geometry';

export interface MiniPlayerDeps {
  window: () => BrowserWindow | null;
  /** Zuletzt gespeicherte Bounds des Miniplayers (state.json) */
  savedBounds: () => WindowBounds | undefined;
  saveBounds: (bounds: WindowBounds) => void;
}

interface Restore {
  bounds: WindowBounds;
  maximized: boolean;
}

const SAVE_DELAY_MS = 400;
const FULLSCREEN_TIMEOUT_MS = 1500;
/** Größter Zeigerversatz, den der Renderer beim Ziehen melden darf. */
const MAX_DRAG = 100_000;

function frameOf(win: BrowserWindow): Size {
  const [outerWidth = 0, outerHeight = 0] = win.getSize();
  const [innerWidth = 0, innerHeight = 0] = win.getContentSize();
  return { width: Math.max(outerWidth - innerWidth, 0), height: Math.max(outerHeight - innerHeight, 0) };
}

async function leaveFullScreen(win: BrowserWindow): Promise<void> {
  if (!win.isFullScreen()) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, FULLSCREEN_TIMEOUT_MS);
    win.once('leave-full-screen', () => {
      clearTimeout(timer);
      resolve();
    });
    win.setFullScreen(false);
  });
}

/**
 * Miniplayer: Das Hauptfenster schrumpft auf ein 16:9-Bild, das über anderen Fenstern bleibt.
 * Es bleibt dasselbe Fenster mit demselben <video>, der Stream läuft ohne Unterbrechung weiter.
 */
export class MiniPlayerWindow {
  private active = false;
  private restore: Restore | null = null;
  private dragStartBounds: WindowBounds | null = null;
  private saveTimer: NodeJS.Timeout | null = null;
  private watched: BrowserWindow | null = null;
  /** Umschalten läuft nacheinander: Ein zweiter Aufruf wartet, bis das Fenster fertig ist. */
  private queue: Promise<boolean> = Promise.resolve(false);
  private readonly onBoundsChange = (): void => this.scheduleSave();

  constructor(private readonly deps: MiniPlayerDeps) {}

  /** Schaltet in den Miniplayer oder zurück und liefert den Zustand danach. */
  set(on: boolean): Promise<boolean> {
    this.queue = this.queue.then(
      () => this.apply(on),
      () => this.apply(on),
    );
    return this.queue;
  }

  private async apply(on: boolean): Promise<boolean> {
    const win = this.deps.window();
    if (!win || win.isDestroyed() || on === this.active) return this.active;
    if (on) await this.enter(win);
    else this.exit(win);
    return this.active;
  }

  dragStart(): void {
    const win = this.deps.window();
    if (!this.active || !win) return;
    this.dragStartBounds = win.getBounds();
  }

  /** Verschiebt das Fenster um den Zeigerversatz seit dragStart(); die Größe bleibt. */
  dragMove(dx: number, dy: number): void {
    const win = this.deps.window();
    const start = this.dragStartBounds;
    if (!this.active || !win || !start) return;
    const limit = (v: number): number => Math.round(Math.min(Math.max(v, -MAX_DRAG), MAX_DRAG));
    win.setBounds({ ...start, x: start.x + limit(dx), y: start.y + limit(dy) });
  }

  dragEnd(): void {
    this.dragStartBounds = null;
  }

  private async enter(win: BrowserWindow): Promise<void> {
    await leaveFullScreen(win);
    const maximized = win.isMaximized();
    this.restore = { bounds: win.getNormalBounds(), maximized };
    if (maximized) win.unmaximize();

    const frame = frameOf(win);
    const saved = this.deps.savedBounds();
    const area = screen.getDisplayMatching(saved ?? win.getBounds()).workArea;
    const target = saved ? fitMiniBounds(saved, area, frame) : defaultMiniBounds(area, frame);

    win.setMinimumSize(MINI_MIN_CONTENT.width + frame.width, MINI_MIN_CONTENT.height + frame.height);
    win.setMaximizable(false);
    win.setFullScreenable(false);
    win.setAspectRatio(16 / 9);
    win.setBounds(target);
    win.setAlwaysOnTop(true, 'floating');
    this.active = true;

    this.watched = win;
    win.on('move', this.onBoundsChange);
    win.on('resize', this.onBoundsChange);
    this.scheduleSave();
  }

  private exit(win: BrowserWindow): void {
    this.unwatch();
    this.deps.saveBounds(win.getBounds());
    this.dragStartBounds = null;
    this.active = false;

    win.setAlwaysOnTop(false);
    win.setAspectRatio(0);
    win.setMaximizable(true);
    win.setFullScreenable(true);
    win.setMinimumSize(MAIN_MIN_SIZE.width, MAIN_MIN_SIZE.height);
    const restore = this.restore;
    this.restore = null;
    if (!restore) return;
    win.setBounds(restore.bounds);
    if (restore.maximized) win.maximize();
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      const win = this.deps.window();
      if (this.active && win && !win.isDestroyed()) this.deps.saveBounds(win.getBounds());
    }, SAVE_DELAY_MS);
  }

  private unwatch(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const win = this.watched;
    this.watched = null;
    if (!win || win.isDestroyed()) return;
    win.off('move', this.onBoundsChange);
    win.off('resize', this.onBoundsChange);
  }
}
