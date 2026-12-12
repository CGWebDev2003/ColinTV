import assert from 'node:assert/strict';
import { videoTime, waitFor } from './harness.mjs';
import { row, withApp } from './player.e2e.mjs';

async function openGuide(win) {
  await waitFor(async () => (await row(win, 'Testbild').innerText()).includes('Testsendung Eins'), { message: 'EPG nicht geladen' });
  await win.getByRole('button', { name: 'Programm (G)' }).click();
  await waitFor(async () => (await win.getByRole('dialog', { name: 'Programm' }).count()) === 1, { message: 'Guide öffnet nicht' });
}

const block = (win, title) => win.getByRole('dialog', { name: 'Programm' }).getByRole('button', { name: new RegExp(`\\d\\d:\\d\\d: ${title}$`) });
const focusedLabel = (win) => win.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');

export const tests = {
  async 'Guide zeigt Sendungen, Details und schaltet den Sender ein'() {
    await withApp(async ({ win, errors }) => {
      await openGuide(win);
      await waitFor(async () => (await block(win, 'Referer Magazin').count()) === 1, { message: 'Sendung fehlt im Raster' });
      assert.equal(await win.locator('[class*="nowLine"]').count(), 1);
      await block(win, 'Referer Magazin').click();
      const details = win.getByRole('dialog', { name: 'Referer Magazin' });
      await waitFor(async () => (await details.count()) === 1, { message: 'Details öffnen nicht' });
      await details.getByRole('button', { name: 'Sender einschalten' }).click();
      await waitFor(async () => (await win.getByRole('dialog', { name: 'Programm' }).count()) === 0, { message: 'Guide schließt nicht' });
      await waitFor(async () => (await row(win, 'Referer TV').getAttribute('data-active')) === 'true', { message: 'Sender nicht gewechselt' });
      await waitFor(async () => (await videoTime(win)) > 1, { message: 'Video läuft nicht' });
      assert.deepEqual(errors, []);
    });
  },

  async 'Details zeigen Untertitel, Folge, Kategorie und Beschreibung; Esc schließt stufenweise'() {
    await withApp(async ({ win }) => {
      await openGuide(win);
      await block(win, 'Testsendung Eins').click();
      const details = win.getByRole('dialog', { name: 'Testsendung Eins' });
      await waitFor(async () => (await details.count()) === 1);
      const text = await details.innerText();
      for (const part of ['Pilot', 'S01 E01', 'Test', 'Eine Sendung & ein Test.', 'läuft · noch']) assert.ok(text.includes(part), `fehlt: ${part}`);
      await win.keyboard.press('Escape');
      await waitFor(async () => (await details.count()) === 0, { message: 'Details schließen nicht' });
      assert.equal(await win.getByRole('dialog', { name: 'Programm' }).count(), 1, 'Guide darf offen bleiben');
      await win.keyboard.press('Escape');
      await waitFor(async () => (await win.getByRole('dialog', { name: 'Programm' }).count()) === 0, { message: 'Guide schließt nicht mit Esc' });
    });
  },

  async 'Esc schließt Details und Guide auch ohne Fokus im Dialog'() {
    await withApp(async ({ win }) => {
      await openGuide(win);
      const guide = win.getByRole('dialog', { name: 'Programm' });
      await block(win, 'Testsendung Eins').click();
      const details = win.getByRole('dialog', { name: 'Testsendung Eins' });
      await waitFor(async () => (await details.count()) === 1);
      await win.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
      await win.keyboard.press('Escape');
      await waitFor(async () => (await details.count()) === 0, { message: 'Esc schließt die Details nicht' });
      assert.equal(await guide.count(), 1, 'Guide muss offen bleiben');
      await win.locator('#guide-title').click();
      await win.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
      await win.keyboard.press('Escape');
      await waitFor(async () => (await guide.count()) === 0, { message: 'Esc schließt den Guide ohne Fokus nicht' });
    });
  },

  async 'Tastatur: Pfeile bewegen den Fokus, Enter öffnet Details'() {
    await withApp(async ({ win }) => {
      await openGuide(win);
      await waitFor(async () => (await focusedLabel(win)).endsWith('Testsendung Eins'), { message: 'Fokus startet nicht auf der laufenden Sendung' });
      await win.keyboard.press('ArrowRight');
      await waitFor(async () => (await focusedLabel(win)).endsWith('Testsendung Zwei'));
      await win.keyboard.press('ArrowDown');
      await waitFor(async () => (await focusedLabel(win)).endsWith('Referer Nachrichten'), { message: `Fokus nach ↓: ${await focusedLabel(win)}` });
      await win.keyboard.press('ArrowLeft');
      await waitFor(async () => (await focusedLabel(win)).endsWith('Referer Magazin'));
      await win.keyboard.press('Enter');
      await waitFor(async () => (await win.getByRole('dialog', { name: 'Referer Magazin' }).count()) === 1, { message: 'Enter öffnet keine Details' });
    });
  },

  async 'wechselt den Tag'() {
    await withApp(async ({ win }) => {
      await openGuide(win);
      await win.getByRole('radio', { name: 'Morgen' }).click();
      await waitFor(async () => (await block(win, 'Programm \\d+').count()) > 0, { message: 'Keine Sendungen für morgen' });
      assert.equal(await block(win, 'Referer Magazin').count(), 0);
      await win.getByRole('button', { name: 'Jetzt' }).click();
      await waitFor(async () => (await win.getByRole('radio', { name: 'Heute' }).getAttribute('aria-checked')) === 'true');
    });
  },
};
