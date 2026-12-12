import assert from 'node:assert/strict';
import { readJson, waitFor } from './harness.mjs';
import { row, withApp } from './player.e2e.mjs';

const manageRow = (win, name) => win.locator('li[data-row-id]', { hasText: name });

async function numbers(dir) {
  const { channels } = await readJson(dir, 'channels.json');
  return Object.fromEntries(channels.map((c) => [c.name, c.number]));
}

async function openSettings(win, tab) {
  await win.getByRole('button', { name: 'Einstellungen' }).click();
  await win.getByRole('button', { name: tab, exact: true }).click();
}

export const tests = {
  async 'verschiebt einen Sender per Drag & Drop auf Platz 1'() {
    await withApp(async ({ win, dir }) => {
      await waitFor(async () => (await row(win, 'Kaputt TV').count()) === 1);
      await openSettings(win, 'Sender');
      const handle = manageRow(win, 'Kaputt TV').getByRole('button', { name: /verschieben/ });
      await handle.dragTo(manageRow(win, 'Testbild'), { targetPosition: { x: 80, y: 4 } });
      await waitFor(async () => (await numbers(dir))['Kaputt TV'] === 1, { message: 'Kaputt TV nicht auf Platz 1' });
      assert.deepEqual(await numbers(dir), { 'Kaputt TV': 1, Testbild: 2, 'Referer TV': 3, 'Pay TV': 4 });
      await win.getByRole('button', { name: 'Schließen (Esc)' }).click();
      const first = win.locator('li[data-channel-id]').first();
      await waitFor(async () => (await first.textContent()).includes('Kaputt TV'), { message: 'Senderliste nicht neu sortiert' });
    });
  },

  async 'setzt den Senderplatz über die Nummerneingabe'() {
    await withApp(async ({ win, dir }) => {
      await openSettings(win, 'Sender');
      const input = win.getByLabel('Senderplatz von Testbild');
      await input.fill('3');
      await input.press('Enter');
      await waitFor(async () => (await numbers(dir)).Testbild === 3, { message: 'Testbild nicht auf Platz 3' });
      assert.deepEqual(await numbers(dir), { 'Referer TV': 1, 'Kaputt TV': 2, Testbild: 3, 'Pay TV': 4 });
    });
  },

  async 'verschiebt per Alt + Pfeiltaste'() {
    await withApp(async ({ win, dir }) => {
      await openSettings(win, 'Sender');
      await manageRow(win, 'Referer TV').getByRole('button', { name: /verschieben/ }).press('Alt+ArrowUp');
      await waitFor(async () => (await numbers(dir))['Referer TV'] === 1, { message: 'Referer TV nicht nach oben verschoben' });
    });
  },

  async 'blendet einen Sender aus und zeigt ihn unter Ausgeblendet'() {
    await withApp(async ({ win, dir }) => {
      await waitFor(async () => (await row(win, 'Referer TV').count()) === 1);
      await openSettings(win, 'Sender');
      await win.getByRole('button', { name: 'Referer TV ausblenden' }).click();
      await waitFor(async () => (await readJson(dir, 'channels.json')).channels.find((c) => c.name === 'Referer TV').hidden === true);
      await win.getByRole('radio', { name: /Ausgeblendet/ }).click();
      await waitFor(async () => (await win.locator('li[data-row-id]').count()) === 2, { message: 'Filter zeigt nicht beide ausgeblendeten Sender' });
      assert.equal(await manageRow(win, 'Pay TV').getByText('IP-Adresse').count(), 1);
      await win.getByRole('button', { name: 'Schließen (Esc)' }).click();
      assert.equal(await row(win, 'Referer TV').count(), 0);
      const { channels } = await readJson(dir, 'channels.json');
      assert.equal(channels.find((c) => c.name === 'Referer TV').hiddenReason, 'user');
    });
  },

  async 'Stern legt die Liste Favoriten an und filtert die Senderliste'() {
    await withApp(async ({ win, dir }) => {
      await waitFor(async () => (await row(win, 'Kaputt TV').count()) === 1);
      await win.getByRole('button', { name: 'Kaputt TV zu Favoriten hinzufügen' }).click();
      const tab = win.getByRole('tab', { name: /Favoriten/ });
      await waitFor(async () => (await tab.count()) === 1, { message: 'Listenwahl erscheint nicht' });
      await tab.click();
      await waitFor(async () => (await win.locator('li[data-channel-id]').count()) === 1, { message: 'Liste nicht gefiltert' });
      assert.equal(await row(win, 'Kaputt TV').count(), 1);
      const { lists } = await readJson(dir, 'favorites.json');
      assert.equal(lists.length, 1);
      assert.equal(lists[0].name, 'Favoriten');
      const state = await readJson(dir, 'state.json');
      await waitFor(async () => (await readJson(dir, 'state.json')).activeListId === lists[0].id, { message: `aktive Liste nicht gespeichert: ${state.activeListId}` });
    });
  },

  async 'Favoritenliste anlegen, befüllen und sortieren'() {
    await withApp(async ({ win, dir }) => {
      await openSettings(win, 'Favoriten');
      await win.getByLabel('Neue Liste').fill('Nachrichten');
      await win.getByRole('button', { name: 'Anlegen' }).click();
      const search = win.getByLabel('Sender hinzufügen');
      for (const name of ['Testbild', 'Referer TV']) {
        await search.fill(name);
        await win.getByRole('button', { name: `${name} zu „Nachrichten“ hinzufügen` }).click();
      }
      await waitFor(async () => (await win.locator('li[data-row-id]').count()) === 2, { message: 'Sender nicht hinzugefügt' });
      await manageRow(win, 'Referer TV').getByRole('button', { name: /verschieben/ }).press('Alt+ArrowUp');
      const ids = async () => (await readJson(dir, 'favorites.json')).lists[0]?.channelIds ?? [];
      const { channels } = await readJson(dir, 'channels.json');
      const id = (name) => channels.find((c) => c.name === name).id;
      await waitFor(async () => JSON.stringify(await ids()) === JSON.stringify([id('Referer TV'), id('Testbild')]), { message: 'Reihenfolge nicht gespeichert' });
      await win.getByRole('button', { name: 'Liste löschen' }).click();
      await win.getByRole('button', { name: 'Wirklich löschen?' }).click();
      await waitFor(async () => (await readJson(dir, 'favorites.json')).lists.length === 0, { message: 'Liste nicht gelöscht' });
    });
  },
};
