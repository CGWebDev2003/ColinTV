// Erzeugt die App-Icons aus assets/brand/icon.svg: build/icon.png (512 px), build/icons/<n>.png und
// build/icon.ico (16–256 px). Braucht Chromium für Playwright und ImageMagick (`magick` oder `convert`).
// Aufruf: node scripts/make-icons.mjs
import { spawnSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'build');
const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
const icoSizes = [16, 24, 32, 48, 64, 128, 256];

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
