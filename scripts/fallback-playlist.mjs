// Baut die Fallback-Liste (siehe scripts/fallback/cli.ts): bündelt das TypeScript mit esbuild und führt es aus.
// Aufruf: npm run fallback -- [Optionen]   ·   Hilfe: npm run fallback -- --help
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(root, 'node_modules', '.cache', 'colintv', 'fallback.mjs');

await build({
  entryPoints: [path.join(root, 'scripts', 'fallback', 'cli.ts')],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  logLevel: 'warning',
});

const { main } = await import(pathToFileURL(outfile).href);
process.exitCode = await main(process.argv.slice(2));
