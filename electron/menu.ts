import { Menu, type MenuItemConstructorOptions } from 'electron';

/**
 * Menüleiste für macOS. Dort hat jede App eine Menüleiste, und ohne Bearbeiten-Menü gehen ⌘C, ⌘V und ⌘A
 * in Eingabefeldern nicht. Bewusst ohne Ansicht-Menü: kein Neuladen und keine Entwicklerwerkzeuge.
 * Unter Windows und Linux bleibt das Fenster ohne Menü (window.ts).
 */
export function macMenuTemplate(appName: string): MenuItemConstructorOptions[] {
  return [
    {
      label: appName,
      submenu: [
        { role: 'about', label: `Über ${appName}` },
        { type: 'separator' },
        { role: 'hide', label: `${appName} ausblenden` },
        { role: 'hideOthers', label: 'Andere ausblenden' },
        { role: 'unhide', label: 'Alle einblenden' },
        { type: 'separator' },
        { role: 'quit', label: `${appName} beenden` },
      ],
    },
    {
      label: 'Bearbeiten',
      submenu: [
        { role: 'undo', label: 'Widerrufen' },
        { role: 'redo', label: 'Wiederholen' },
        { type: 'separator' },
        { role: 'cut', label: 'Ausschneiden' },
        { role: 'copy', label: 'Kopieren' },
        { role: 'paste', label: 'Einsetzen' },
        { role: 'selectAll', label: 'Alles auswählen' },
      ],
    },
    {
      label: 'Fenster',
      role: 'window',
      submenu: [
        { role: 'minimize', label: 'Im Dock ablegen' },
        { role: 'zoom', label: 'Zoomen' },
        { type: 'separator' },
        { role: 'close', label: 'Fenster schließen' },
      ],
    },
  ];
}

/** Setzt unter macOS die Menüleiste; auf anderen Systemen passiert nichts. */
export function installMacMenu(appName: string): void {
  if (process.platform !== 'darwin') return;
  Menu.setApplicationMenu(Menu.buildFromTemplate(macMenuTemplate(appName)));
}
