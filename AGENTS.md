# ColinTV – Hinweise für Agents

ColinTV ist eine Electron-Desktop-App (Electron + Vite + React + TypeScript), **kein** Next.js-Projekt.

- `electron/` – Main-Prozess und Preload (gebündelt mit esbuild nach `dist-electron/`).
- `shared/` – reine, testbare Logik und Typen für Main und Renderer.
- `src/` – React-Renderer (CSS Modules, Design Tokens in `src/styles/tokens.css`).
- Electron-APIs ändern sich zwischen Major-Versionen: vor der Nutzung die Doku der installierten Version prüfen (`node_modules/electron/electron.d.ts`).
- Tests: `npm test` (Vitest), `npm run e2e` (Playwright `_electron` unter xvfb).
- Build: `npm run dist:win` (portable .exe nach `release/`), `npm run dist:dir` (ausgepackte App zum Testen), `npm run icons` (Icons aus `assets/brand/icon.svg`).
