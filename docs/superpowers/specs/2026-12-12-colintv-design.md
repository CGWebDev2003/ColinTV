# ColinTV – Design

Stand: 2026-12-12 · freigegeben im Chat

## Zweck
Lokale Windows-Desktop-App zum Schauen legaler, frei verfügbarer TV-Livestreams (M3U/HLS).
Kein VLC, kein Server, keine Cloud. Alles läuft und speichert lokal. Oberfläche auf Deutsch,
dunkel und hochwertig wie eine gute Streaming-App, Zappen fühlt sich schnell an.

## Ziele
- M3U-Import per URL oder Datei, mehrere Quellen, Startquelle iptv-org Deutschland
  (`https://iptv-org.github.io/iptv/countries/de.m3u`).
- Senderplätze frei belegen (Drag & Drop + Nummern), ausblenden, Favoritenlisten.
- Defekte Streams erkennen, kurz neu versuchen, dann als offline markieren.
- XMLTV-EPG (.xml/.xml.gz), täglich im Hintergrund, Streaming-Parser, nur eigene Sender cachen,
  Zuordnung über tvg-id + manuelle Zuordnung. Jetzt/Fortschritt/Danach in der Senderliste,
  Raster-Guide mit Detailansicht.
- Player: Vollbild, Lautstärke, Stumm, OSD beim Umschalten, Tastatur wie am Fernseher,
  letzten Sender merken und beim Start abspielen.
- Portabler Windows-Build (.exe) + README.

## Nicht-Ziele / Anti-Ziele
- Kein Next.js, kein Supabase, keine nativen Node-Module, keine Cloud-Dienste.
- Keine Aufnahme/Timeshift, kein DRM.
- Keine illegalen Restreams: Einträge, deren Stream-URL auf eine nackte IP-Adresse zeigt,
  werden beim Import automatisch ausgeblendet (sichtbar unter „Ausgeblendet“, wieder einblendbar).
- `webSecurity` wird nicht global abgeschaltet; kein `nodeIntegration`.

## Entscheidungen (vom Nutzer)
- Stack: Electron + Vite + React + TypeScript, electron-builder, hls.js.
- Daten: JSON-Dateien in `data/` – portabel neben der .exe (`PORTABLE_EXECUTABLE_DIR`), sonst in `userData`.
- Sicherheit: contextIsolation an, nodeIntegration aus, nur Preload + contextBridge.
- Playlists und EPG im Main-Prozess laden; CORS-Header und Referer/User-Agent pro Sender über `session.webRequest`.
- Das Next.js-Gerüst wird ersetzt; CLAUDE.md/AGENTS.md werden auf Electron/Vite angepasst
  (Kernregeln bleiben: CSS Modules, Tokens, 4px-Skala, strict TS, Conventional Commits, CHANGELOG, SemVer).
- IP-Einträge beim Import ausblenden.

## Ansätze
1. **Electron + Vite + React, Logik im Main-Prozess, Renderer nur UI (gewählt).** Netz, Dateien, EPG-Parsing
   laufen in Node; der Renderer bekommt fertige Daten über eine schmale, typisierte IPC-API. Sicher, CORS-frei,
   große EPG-Dateien blockieren die UI nicht.
2. Logik im Renderer mit abgeschalteter webSecurity – verworfen (Nutzer verbietet es, unsicher).
3. Lokaler HTTP-Proxy-Server für Streams – verworfen („ohne Server“), unnötig dank `session.webRequest`.

## Calls des Builders (Claudes Entscheidungen)
- EPG-Voreinstellung: `https://iptv-epg.org/files/epg-de.xml.gz` (437 Sender, 8 Tage, ~79k Sendungen,
  52 MB entpackt; 80/259 IDs der Startquelle passen nach Normalisierung – beste getestete Quelle).
- Matching: exakte tvg-id → normalisierte ID (klein, `@feed` und `.de` weg, nur a–z0–9) → normalisierter
  display-name; manuelle Zuordnung hat Vorrang.
- XML-Parser: `saxes` (reines JS). Keine Store-Library, React Context + Reducer. Drag & Drop nativ.
- Schriften lokal gebündelt (kein externer Request). Guide/Einstellungen via `React.lazy`.
- Logos werden im Main-Prozess nach `data/logos` gecacht.
- Retry: 2 Neuversuche mit Backoff, dann „offline“; Offline-Status bleibt bis zum nächsten erfolgreichen Abspielen/Neuladen.
- Atomare JSON-Writes (tmp-Datei + rename).
- Tests: Vitest (Parser, Matching, Nummerierung, Store) + Playwright `_electron` unter xvfb, Screenshots bei
  375/768/1440 px Fensterbreite.
- App-Icon aus dem TV-Symbol des Logos (quadratisch), `.ico` 16–256, PNGs; Schriftlogo in der Kopfzeile.
- Windows-.exe wird unter Linux gebaut; Icon-Einbettung braucht Wine – falls nicht verfügbar, Windows-Build dokumentieren.

## Offen für den Builder
- Genaue visuelle Gestaltung innerhalb der Tokens, Animationen, Raster-Fenster des Guides.
