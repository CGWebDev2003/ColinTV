// E2E-Runner: führt alle *.e2e.mjs-Dateien nacheinander aus (unter Linux ohne Display via xvfb-run).
import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ensureHlsFixture } from './harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

if (process.platform === 'linux' && !process.env.DISPLAY) {
  const r = spawnSync('xvfb-run', ['-a', '--server-args=-screen 0 1920x1080x24', process.execPath, fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const filter = process.argv[2] ?? '';
await ensureHlsFixture();
const files = (await readdir(here)).filter((f) => f.endsWith('.e2e.mjs')).sort();
let passed = 0;
let failed = 0;
for (const file of files) {
  const mod = await import(pathToFileURL(path.join(here, file)).href);
  for (const [name, fn] of Object.entries(mod.tests ?? {})) {
    if (filter && !`${file} › ${name}`.includes(filter)) continue;
    const started = Date.now();
    try {
      await fn();
      passed++;
      console.log(`  ✓ ${file} › ${name} (${Date.now() - started} ms)`);
    } catch (err) {
      failed++;
      console.log(`  ✗ ${file} › ${name}\n    ${err instanceof Error ? err.stack : String(err)}`);
    }
  }
}
console.log(`\nE2E: ${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed === 0 ? 0 : 1);
