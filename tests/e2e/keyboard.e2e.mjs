import assert from 'node:assert/strict';
import { waitFor } from './harness.mjs';
import { row, withApp } from './player.e2e.mjs';

const osd = (win) => win.locator('[role="status"][data-visible]');
const osdText = async (win) => ((await osd(win).count()) === 1 ? await osd(win).innerText() : '');
const isActive = async (win, name) => (await row(win, name).getAttribute('data-active')) === 'true';

async function ready(win) {
  await waitFor(() => isActive(win, 'Testbild'), { message: 'Startsender läuft nicht' });
  await win.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
}

export const tests = {
  async 'Zifferneingabe auf freien oder ausgeblendeten Platz zeigt Hinweis und schaltet nicht um'() {
    await withApp(async ({ win, errors }) => {
      await ready(win);
      await win.keyboard.press('9');
      await win.keyboard.press('9');
      await waitFor(async () => (await osdText(win)).startsWith('99'), { message: 'OSD zeigt die Ziffern nicht' });
      await waitFor(async () => (await osdText(win)).includes('Platz 99 nicht belegt'), { message: `Hinweis fehlt: ${await osdText(win)}` });
      assert.ok(await isActive(win, 'Testbild'), 'Sender darf nicht wechseln');
      // Platz 4 ist Pay TV – beim Import ausgeblendet (Stream über IP-Adresse).
      await win.keyboard.press('4');
      await win.keyboard.press('Enter');
      await waitFor(async () => (await osdText(win)).includes('Platz 4 nicht belegt'), { message: 'Ausgeblendeter Platz wird gewählt' });
      assert.ok(await isActive(win, 'Testbild'));
      assert.deepEqual(errors, []);
    });
  },

  async 'Ziffern wählen den Platz, Backspace springt zum letzten Sender zurück'() {
    await withApp(async ({ win }) => {
      await ready(win);
      await win.keyboard.press('2');
      await waitFor(async () => (await osdText(win)).includes('Referer TV'), { message: 'Vorschau des Platzes fehlt' });
      await waitFor(() => isActive(win, 'Referer TV'), { message: 'Platz 2 wird nach der Pause nicht gewählt' });
      await waitFor(async () => (await osdText(win)).includes('Referer Magazin'), { message: 'OSD zeigt die laufende Sendung nicht' });
      await win.keyboard.press('Backspace');
      await waitFor(() => isActive(win, 'Testbild'), { message: 'Backspace springt nicht zurück' });
      await win.keyboard.press('3');
      await win.keyboard.press('Enter');
      await waitFor(() => isActive(win, 'Kaputt TV'), { message: 'Enter wählt nicht sofort' });
    });
  },

  async 'Pfeiltasten zappen und blenden das OSD ein'() {
    await withApp(async ({ win }) => {
      await ready(win);
      await win.keyboard.press('ArrowDown');
      await waitFor(() => isActive(win, 'Referer TV'), { message: '↓ zappt nicht' });
      await waitFor(async () => (await osdText(win)).includes('Referer TV'));
      await win.keyboard.press('ArrowUp');
      await win.keyboard.press('ArrowUp');
      await waitFor(() => isActive(win, 'Kaputt TV'), { message: '↑ läuft nicht über den Anfang herum' });
      await waitFor(async () => (await osd(win).getAttribute('data-visible')) === 'false', { timeout: 8000, message: 'OSD blendet nicht aus' });
    });
  },

  async 'M schaltet stumm, G öffnet und schließt das Programm, Esc schließt die Einstellungen'() {
    await withApp(async ({ win }) => {
      await ready(win);
      const muted = () => win.evaluate(() => document.querySelector('video')?.muted ?? null);
      await win.keyboard.press('m');
      await waitFor(async () => (await muted()) === true, { message: 'M schaltet nicht stumm' });
      await waitFor(async () => (await osdText(win)).includes('Ton aus'));
      await win.keyboard.press('M');
      await waitFor(async () => (await muted()) === false, { message: 'M schaltet den Ton nicht wieder an' });

      await win.keyboard.press('g');
      await waitFor(async () => (await win.getByRole('dialog', { name: 'Programm' }).count()) === 1, { message: 'G öffnet das Programm nicht' });
      await win.keyboard.press('g');
      await waitFor(async () => (await win.getByRole('dialog', { name: 'Programm' }).count()) === 0, { message: 'G schließt das Programm nicht' });

      await win.getByRole('button', { name: 'Einstellungen' }).click();
      const search = win.getByRole('searchbox', { name: 'Suchen' });
      await search.click();
      await win.keyboard.type('1m');
      assert.equal(await search.inputValue(), '1m', 'Eingabefelder bekommen alle Tasten');
      assert.equal(await muted(), false, 'M im Eingabefeld darf nicht stumm schalten');
      await win.keyboard.press('Escape');
      await waitFor(async () => (await win.getByRole('dialog', { name: 'Einstellungen' }).count()) === 0, { message: 'Esc schließt die Einstellungen nicht' });
      assert.ok(await isActive(win, 'Testbild'), 'Ziffern im Eingabefeld dürfen nicht umschalten');
    });
  },
};
