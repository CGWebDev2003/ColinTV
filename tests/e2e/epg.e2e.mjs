import assert from 'node:assert/strict';
import { readJson, waitFor } from './harness.mjs';
import { row, withApp } from './player.e2e.mjs';

const text = async (locator) => (await locator.count()) > 0 ? await locator.innerText() : '';

export const tests = {
  async 'zeigt Jetzt, Fortschritt und Danach in der Senderliste (gzip-Quelle)'() {
    await withApp(
      async ({ win, dir }) => {
        const testbild = row(win, 'Testbild');
        await waitFor(async () => (await text(testbild)).includes('Testsendung Eins'), { message: 'Jetzt-Titel fehlt' });
        assert.match(await testbild.innerText(), /Danach \d\d:\d\d · Testsendung Zwei/);
        const progress = Number(await testbild.getByRole('progressbar').getAttribute('aria-valuenow'));
        assert.ok(progress >= 45 && progress <= 55, `Fortschritt ${progress}`);
        assert.match(await text(row(win, 'Referer TV')), /Referer Magazin/);
        const cache = await readJson(dir, 'epg-cache.json');
        assert.deepEqual(Object.keys(cache.byEpgId).sort(), ['RefTV.de', 'Testbild.de']);
      },
      { settings: (base) => ({ epgUrl: `${base}/epg.xml.gz` }) },
    );
  },

  async 'ordnet einen Sender manuell zu'() {
    await withApp(async ({ win, dir }) => {
      await waitFor(async () => (await text(row(win, 'Testbild'))).includes('Testsendung Eins'));
      await win.getByRole('button', { name: 'Einstellungen' }).click();
      await win.getByRole('button', { name: 'Programm', exact: true }).click();
      const kaputt = win.locator('li[data-epg-row]', { hasText: 'Kaputt TV' });
      await kaputt.getByRole('button', { name: 'Zuordnen' }).click();
      await win.getByLabel('Programm für Kaputt TV suchen').fill('Zuordnung');
      await win.getByRole('button', { name: /Zuordnungskanal/ }).click();
      await waitFor(async () => (await readJson(dir, 'channels.json')).channels.find((c) => c.name === 'Kaputt TV').epgOverride === 'Mapping.de');
      await waitFor(async () => (await text(kaputt)).includes('Zuordnungskanal · manuell'), { message: 'Zuordnung nicht angezeigt' });
      await win.getByRole('button', { name: 'Schließen (Esc)' }).click();
      await waitFor(async () => (await text(row(win, 'Kaputt TV'))).includes('Zugeordnete Show'), { message: 'Sendung der Zuordnung fehlt' });
    });
  },

  async 'behält die Programmdaten, wenn die neue Adresse nicht lädt'() {
    await withApp(async ({ win, srv }) => {
      await waitFor(async () => (await text(row(win, 'Testbild'))).includes('Testsendung Eins'));
      await win.getByRole('button', { name: 'Einstellungen' }).click();
      await win.getByRole('button', { name: 'Programm', exact: true }).click();
      const field = win.getByLabel('XMLTV-Adresse (.xml oder .xml.gz)');
      await field.fill(`${srv.base}/gibt-es-nicht.xml`);
      await win.getByRole('button', { name: 'Speichern' }).click();
      await waitFor(async () => (await win.getByText('Aktualisierung fehlgeschlagen: Download fehlgeschlagen (HTTP 404)').count()) === 1, { message: 'Fehlermeldung fehlt' });
      await win.getByRole('button', { name: 'Schließen (Esc)' }).click();
      assert.match(await text(row(win, 'Testbild')), /Testsendung Eins/);
    });
  },

  async 'lehnt eine ungültige EPG-Adresse ab'() {
    await withApp(async ({ win }) => {
      await win.getByRole('button', { name: 'Einstellungen' }).click();
      await win.getByRole('button', { name: 'Programm', exact: true }).click();
      await win.getByLabel('XMLTV-Adresse (.xml oder .xml.gz)').fill('keine adresse');
      await win.getByRole('button', { name: 'Speichern' }).click();
      await waitFor(async () => (await win.getByText('Bitte eine gültige Adresse eingeben (http:// oder https://)').count()) === 1, { message: 'Validierungsfehler fehlt' });
    });
  },
};
