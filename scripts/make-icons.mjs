// Erzeugt die App-Icons aus assets/brand/icon.svg: build/icon.png (512 px), build/icons/<n>.png,
// build/icon.ico (16–256 px) und build/icon.icns (macOS, 16–1024 px). Braucht Chromium für Playwright und
// ImageMagick (`magick` oder `convert`).
// Aufruf: node scripts/make-icons.mjs
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'build');
const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
const icoSizes = [16, 24, 32, 48, 64, 128, 256];
// macOS-Icons stehen im Apple-Raster: Die Kachel füllt 824 von 1024 px, ringsum bleibt Rand.
const MAC_TILE = 824 / 1024;
// ICNS-Einträge (Typ → Kantenlänge in px); alle als PNG.
const icnsEntries = [
  ['icp4', 16],
  ['icp5', 32],
  ['ic11', 32],
  ['ic12', 64],
  ['ic07', 128],
  ['ic13', 256],
  ['ic08', 256],
  ['ic14', 512],
  ['ic09', 512],
  ['ic10', 1024],
];

/** Baut eine .icns-Datei: Kopf „icns“ + Gesamtlänge, danach je Eintrag Typ + Länge + PNG-Daten. */
function buildIcns(entries) {
  const chunks = entries.map(([type, png]) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, 'ascii');
    head.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([head, png]);
  });
  const head = Buffer.alloc(8);
  head.write('icns', 0, 'ascii');
  head.writeUInt32BE(8 + chunks.reduce((sum, c) => sum + c.length, 0), 4);
  return Buffer.concat([head, ...chunks]);
}

const svg = await readFile(path.join(root, 'assets/brand/icon.svg'), 'utf8');
await mkdir(path.join(out, 'icons'), { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage();
  for (const size of sizes) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await page.screenshot({ path: path.join(out, 'icons', `${size}.png`), omitBackground: true });
  }

  const macPngs = new Map();
  for (const size of new Set(icnsEntries.map(([, s]) => s))) {
    const tile = Math.round(size * MAC_TILE);
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}body{display:grid;place-items:center;width:${size}px;height:${size}px}` +
        `svg{display:block;width:${tile}px;height:${tile}px}</style>${svg}`,
    );
    macPngs.set(size, await page.screenshot({ omitBackground: true }));
  }
  await writeFile(path.join(out, 'icon.icns'), buildIcns(icnsEntries.map(([type, size]) => [type, macPngs.get(size)])));
} finally {
  await browser.close();
}

const magick = spawnSync('magick', ['-version']).status === 0 ? 'magick' : 'convert';
const run = (args) => {
  const r = spawnSync(magick, args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`${magick} ${args.join(' ')} fehlgeschlagen`);
};
run([path.join(out, 'icons', '512.png'), path.join(out, 'icon.png')]);
run([...icoSizes.map((s) => path.join(out, 'icons', `${s}.png`)), path.join(out, 'icon.ico')]);
console.log('Icons geschrieben nach', out);
