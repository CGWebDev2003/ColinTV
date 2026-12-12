// Dev loop: Vite dev server for the renderer, esbuild watch for main/preload, Electron restarted on main changes.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import electronPath from 'electron';
import { watchElectron } from './build-electron.mjs';

const server = await createServer({ configFile: 'vite.config.ts' });
await server.listen();
const url = server.resolvedUrls?.local[0] ?? 'http://localhost:5173/';

let child = null;
function startElectron() {
  if (child) {
    child.removeAllListeners('exit');
    child.kill();
  }
  child = spawn(String(electronPath), ['.'], {
    stdio: 'inherit',
    env: { ...process.env, VITE_DEV_SERVER_URL: url },
  });
  child.on('exit', () => process.exit(0));
}

await watchElectron(startElectron);
