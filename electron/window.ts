import { app, BrowserWindow, shell } from 'electron';
import path from 'node:path';
import { serve } from 'vitron/main';

/** Adresse des Renderers: gepackt liefert Vitron die Dateien unter einer festen, nur in der App gültigen Adresse aus. */
export const RENDERER_ORIGIN = app.isPackaged ? 'http://vitron.localhost' : `http://localhost:${process.env.PORT}`;

/** Kleinste Größe des großen Fensters (der Miniplayer darf kleiner sein). */
export const MAIN_MIN_SIZE = { width: 360, height: 560 } as const;

export function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: MAIN_MIN_SIZE.width,
    minHeight: MAIN_MIN_SIZE.height,
    show: false,
    backgroundColor: '#06090f',
    title: 'ColinTV',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  win.setMenu(null);
  win.once('ready-to-show', () => win.show());

  // Keine fremden Fenster und keine Navigation weg von der App.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event) => event.preventDefault());

  serve(win, { directory: path.join(__dirname, '../renderer'), port: process.env.PORT }).catch((err: unknown) => {
    console.error('Oberfläche konnte nicht geladen werden', err);
    app.quit();
  });
  return win;
}
