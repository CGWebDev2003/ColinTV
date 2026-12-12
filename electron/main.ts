import { app, BrowserWindow } from 'electron';
import { createMainWindow } from './window';

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

let mainWindow: BrowserWindow | null = null;

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

app.whenReady().then(() => {
  mainWindow = createMainWindow();
});

app.on('window-all-closed', () => app.quit());
