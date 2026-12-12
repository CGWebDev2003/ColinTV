import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readJson, root, setWindowSize, waitFor } from './harness.mjs';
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

  async 'Senderliste lässt sich ein- und ausklappen und bleibt nach dem Neustart eingeklappt'() {
    const playerWidth = (win) => win.locator('main > div').first().evaluate((el) => el.getBoundingClientRect().width);
    const { dir, port } = await withApp(async ({ app, win, dir: dataDir, errors }) => {
      await setWindowSize(app, 1440, 900);
      await waitFor(async () => (await row(win, 'Testbild').getAttribute('data-active')) === 'true');
      const toggle = win.getByRole('button', { name: 'Senderliste ausblenden (S)' });
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      assert.equal(await toggle.getAttribute('aria-controls'), await sidebar(win).getAttribute('id'));
      const before = await playerWidth(win);

      await toggle.click();
      await waitFor(async () => !(await sidebar(win).isVisible()), { message: 'Klick klappt die Liste nicht ein' });
      const expand = win.getByRole('button', { name: 'Senderliste einblenden (S)' });
      assert.equal(await expand.getAttribute('aria-expanded'), 'false');
      await waitFor(async () => (await playerWidth(win)) > before + 100, { message: 'Player nutzt die frei gewordene Breite nicht' });

      await win.keyboard.press('s');
      await waitFor(() => sidebar(win).isVisible(), { message: 'S klappt die Liste nicht wieder aus' });
      await win.keyboard.press('s');
      await waitFor(async () => !(await sidebar(win).isVisible()), { message: 'S klappt die Liste nicht ein' });
      await waitFor(async () => (await readJson(dataDir, 'state.json')).sidebarCollapsed === true, { message: 'Zustand nicht gespeichert' });

      // Im Vollbild holt S die Liste als Overlay herein, obwohl sie eingeklappt ist.
      await win.keyboard.press('f');
      await waitFor(() => isFullscreen(win));
      await win.keyboard.press('s');
      await waitFor(() => sidebar(win).isVisible(), { message: 'S zeigt die Liste im Vollbild nicht' });
      await win.keyboard.press('s');
      await waitFor(async () => !(await sidebar(win).isVisible()), { message: 'S verbirgt die Liste im Vollbild nicht' });
      await win.keyboard.press('f');
      await waitFor(async () => !(await isFullscreen(win)));
      assert.deepEqual(errors, []);
    });
    await withApp(
      async ({ win }) => {
        await waitFor(() => win.getByRole('button', { name: 'Senderliste einblenden (S)' }).isVisible(), { message: 'Eingeklappter Zustand geht beim Neustart verloren' });
        assert.equal(await sidebar(win).isVisible(), false);
      },
      { dataDir: dir, port },
    );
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

  async 'Zweiter Start (Doppelklick) beendet sich sofort, ohne Daten anzufassen'() {
    await withApp(async ({ win }) => {
      await waitFor(async () => (await row(win, 'Testbild').getAttribute('data-active')) === 'true');
      const secondDir = await mkdtemp(path.join(tmpdir(), 'colintv-second-'));
      const touched = [];
      const watcher = watch(secondDir, (_event, file) => touched.push(file));
      const electronPath = createRequire(import.meta.url)('electron');
      const env = { ...process.env, COLINTV_DATA_DIR: secondDir, VITE_DEV_SERVER_URL: '' };
      // Als root (CI-Container) startet Chromium nur ohne Sandbox – Playwright setzt das für die erste Instanz selbst.
      const args = process.getuid?.() === 0 ? ['--no-sandbox', root] : [root];
      const second = spawn(electronPath, args, { cwd: root, env, stdio: 'ignore' });
      const code = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          second.kill();
          reject(new Error('Zweite Instanz beendet sich nicht'));
        }, 20_000);
        second.on('exit', (c) => {
          clearTimeout(timer);
          resolve(c);
        });
      });
      await new Promise((r) => setTimeout(r, 300));
      watcher.close();
      assert.equal(code, 0);
      assert.deepEqual(touched, [], `zweite Instanz hat Dateien angelegt: ${touched.join(', ')}`);
    });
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
