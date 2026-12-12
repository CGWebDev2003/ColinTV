import { waitFor } from './harness.mjs';
import { row, withApp } from './player.e2e.mjs';

const isFullscreen = (win) => win.evaluate(() => document.fullscreenElement !== null);
const sidebar = (win) => win.locator('aside');

export const tests = {
  async 'Vollbild: Senderliste erscheint am linken Rand als Overlay'() {
    await withApp(async ({ win }) => {
      await waitFor(async () => (await row(win, 'Testbild').getAttribute('data-active')) === 'true');
      await win.keyboard.press('f');
      await waitFor(() => isFullscreen(win), { message: 'F schaltet nicht in den Vollbildmodus' });
      await waitFor(async () => !(await sidebar(win).isVisible()), { message: 'Liste bleibt im Vollbild sichtbar' });
      const { width, height } = await win.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
      await win.mouse.move(width / 2, height / 2);
      await win.mouse.move(1, height / 2, { steps: 4 });
      await waitFor(() => sidebar(win).isVisible(), { message: 'Linker Rand zeigt die Liste nicht' });
      await row(win, 'Referer TV').locator('button').first().click();
      await waitFor(async () => (await row(win, 'Referer TV').getAttribute('data-active')) === 'true', { message: 'Klick im Overlay schaltet nicht um' });
      await win.mouse.move(width - 10, height / 2, { steps: 4 });
      await waitFor(async () => !(await sidebar(win).isVisible()), { message: 'Overlay schließt nicht, wenn die Maus es verlässt' });
      await win.keyboard.press('f');
      await waitFor(async () => !(await isFullscreen(win)), { message: 'F verlässt den Vollbildmodus nicht' });
      await waitFor(() => sidebar(win).isVisible(), { message: 'Liste fehlt nach dem Vollbild' });
    });
  },

  async 'Fehlgeschlagene EPG-Aktualisierung erscheint als Hinweis'() {
    await withApp(
      async ({ win }) => {
        await waitFor(async () => (await win.locator('[aria-live] >> text=/Programmdaten/').count()) === 1, {
          timeout: 30_000,
          message: 'Kein Hinweis zum EPG-Fehler',
        });
      },
      { settings: (base) => ({ epgUrl: `${base}/fehlt.xml.gz` }) },
    );
  },

  async 'Info zeigt Tastenkürzel, OSD-Dauer ist einstellbar'() {
    await withApp(async ({ win }) => {
      await win.getByRole('button', { name: 'Einstellungen' }).click();
      await win.getByRole('button', { name: 'Info', exact: true }).click();
      const dialog = win.getByRole('dialog', { name: 'Einstellungen' });
      for (const part of ['Sender wechseln', 'Senderplatz wählen', 'Vollbild', 'Stumm', 'Programm', 'Letzter Sender']) {
        await waitFor(async () => (await dialog.innerText()).includes(part), { message: `Tastenkürzel fehlt: ${part}` });
      }
      await dialog.getByRole('radio', { name: '8 s' }).click();
      await waitFor(async () => (await win.evaluate(() => window.colintv.getSnapshot())).settings.osdSeconds === 8, { message: 'OSD-Dauer wird nicht gespeichert' });
      await waitFor(async () => (await dialog.getByRole('radio', { name: '8 s' }).getAttribute('aria-checked')) === 'true', { message: 'Auswahl wird nicht angezeigt' });
    });
  },
};
