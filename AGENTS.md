# ColinTV – Hinweise für Agents

ColinTV ist eine Electron-Desktop-App (Electron + Vite + React + TypeScript), **kein** Next.js-Projekt.

- `electron/` – Main-Prozess und Preload (gebündelt mit [Vitron](https://vitron.tada5hi.net) nach `.vitron/`, Einstellungen in `vitron.config.mjs`).
- `shared/` – reine, testbare Logik und Typen für Main und Renderer.
- `src/` – React-Renderer (CSS Modules, Design Tokens in `src/styles/tokens.css`).
- Electron-APIs ändern sich zwischen Major-Versionen: vor der Nutzung die Doku der installierten Version prüfen (`node_modules/electron/electron.d.ts`).
- Tests: `npm test` (Vitest), `npm run e2e` (packt die App und startet sie mit Playwright `_electron`, unter Linux mit xvfb).
- Build: `npm run dist:win` (Setup.exe), `npm run dist:linux` (.deb), `npm run dist:mac` (.dmg, nur auf einem Mac), jeweils nach `release/` (Einstellungen in `electron-builder.yml`); `npm run dist:dir` (ausgepackte App zum Testen), `npm run icons` (Icons aus `assets/brand/icon.svg`).
- Release: `.github/workflows/release.yml` baut die Installer in jedem PR und veröffentlicht nach dem Merge den Release `v<Version>`, wenn die Version in `package.json` neu ist (Text aus `CHANGELOG.md`).
