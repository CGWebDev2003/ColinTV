<p align="center"><img src="assets/brand/colintv-logo-original.webp" alt="ColinTV" width="520"></p>

# ColinTV

ColinTV ist eine lokale Fernseh-App für Windows. Sie spielt legale, frei verfügbare TV-Livestreams aus M3U-Playlists (HLS/m3u8) ab. Du brauchst dafür weder VLC noch einen Server oder eine Cloud: Senderliste, Favoriten, Programmdaten und Logos liegen ausschließlich lokal in einem `data`-Ordner.

## Funktionen

- **Playlists:** M3U per Adresse oder Datei importieren, mehrere Quellen gleichzeitig. Gelesen werden `tvg-id`, `tvg-name`, `tvg-logo`, `group-title` und `#EXTVLCOPT` (`http-referrer`, `http-user-agent`). Beim ersten Start ist die Deutschland-Playlist von [iptv-org](https://github.com/iptv-org/iptv) eingetragen.
- **Senderplätze:** Reihenfolge per Drag & Drop, Wunschnummer eintippen oder mit Alt + ↑/↓ verschieben. Sender lassen sich aus- und wieder einblenden. Einträge, deren Stream über eine nackte IP-Adresse läuft, werden beim Import automatisch ausgeblendet.
- **Favoritenlisten:** beliebig viele Listen anlegen, umbenennen, sortieren und in der Kopfzeile umschalten. Das Zappen bleibt innerhalb der gewählten Liste.
- **Defekte Streams:** Ein Stream, der nicht startet, wird kurz erneut versucht und danach als „Offline“ markiert.
- **Programmguide (EPG):** XMLTV-Quelle (`.xml` oder `.xml.gz`), voreingestellt ist [iptv-epg.org](https://iptv-epg.org) für Deutschland. Die Datei wird beim Start aktualisiert, wenn sie älter als 24 Stunden ist, und gestreamt verarbeitet. Gespeichert werden nur Sendungen deiner Sender. Die Zuordnung läuft automatisch über `tvg-id` und Sendernamen. Sender, die nicht passen, ordnest du von Hand zu.
- **Senderliste mit EPG:** laufende Sendung mit Restzeit und Fortschrittsbalken, dazu die nächste Sendung.
- **Guide-Ansicht:** Raster mit Zeitachse und Sendern als Zeilen, Tagesauswahl (heute bis +7 Tage), „Jetzt“-Taste und Details zu jeder Sendung.
- **Player:** Vollbild, Lautstärke und Stumm. Beim Umschalten erscheint eine Einblendung mit Senderplatz, Logo, aktueller und nächster Sendung. Steuerung und Mauszeiger blenden sich nach 3 Sekunden ohne Bewegung aus. Im Vollbild holt die Maus am linken Rand die Senderliste herein.
- **Start mit dem letzten Sender:** Lautstärke, Stumm, gewählte Liste und der zuletzt gesehene Sender bleiben erhalten.

## Starten

1. `ColinTV-1.0.0-portable.exe` an einen beliebigen Ort kopieren, zum Beispiel in einen eigenen Ordner oder auf einen USB-Stick.
2. Doppelklicken. Es gibt keine Installation und keine Administratorrechte.
3. Beim ersten Start lädt ColinTV die Startplaylist und danach die Programmdaten. Das dauert je nach Verbindung einige Sekunden.

Die .exe ist nicht digital signiert. Windows SmartScreen kann deshalb beim ersten Start „Der Computer wurde durch Windows geschützt“ anzeigen. Über **Weitere Informationen → Trotzdem ausführen** startest du die App.

## Bedienung

Alles geht mit der Maus und mit der Tastatur. Die Übersicht der Tastenkürzel findest du auch in der App unter **Einstellungen › Info**.

| Taste | Funktion |
| --- | --- |
| ↑ / ↓ | Sender wechseln (innerhalb der gewählten Liste) |
| 0 – 9 | Senderplatz wählen: 1, 2 → Platz 12 nach kurzer Pause, **Enter** sofort |
| Backspace | Zurück zum letzten Sender |
| F | Vollbild an/aus |
| M | Stumm an/aus |
| + / − | Lautstärke |
| G | Programmguide öffnen/schließen |
| Esc | Zurück: schließt Details, Guide, Einstellungen oder verlässt das Vollbild |

Im Guide bewegst du dich mit den Pfeiltasten von Sendung zu Sendung. **Enter** öffnet die Details.

Ein freier oder ausgeblendeter Platz meldet „Platz N nicht belegt“. Der Sender wechselt dann nicht.

## Einstellungen

- **Sender:** Plätze vergeben und sortieren, Sender aus- und einblenden, suchen und filtern.
- **Favoriten:** Listen anlegen, befüllen, sortieren, umbenennen und löschen.
- **Programm:** XMLTV-Adresse eintragen, jetzt aktualisieren, Sender manuell zuordnen.
- **Quellen:** Playlists per Adresse oder Datei hinzufügen, neu laden oder entfernen.
- **Info:** Dauer der Einblendung, Tastenkürzel, Version und Datenordner.

## Datenordner

| Variante | Ort |
| --- | --- |
| Portable .exe | Ordner `data` direkt neben der .exe |
| Ausgepackte App / Entwicklung | `%APPDATA%\ColinTV\data` |

Ist der Ordner neben der .exe nicht beschreibbar, zum Beispiel auf einem schreibgeschützten Stick, nutzt ColinTV automatisch `%APPDATA%\ColinTV\data`. Den tatsächlich verwendeten Pfad zeigt **Einstellungen › Info**.

Inhalt:

| Datei | Inhalt |
| --- | --- |
| `sources.json` | Playlist-Quellen |
| `channels.json` | Sender mit Platz, Sichtbarkeit, Status und EPG-Zuordnung |
| `favorites.json` | Favoritenlisten |
| `settings.json` | EPG-Adresse und Dauer der Einblendung |
| `state.json` | Lautstärke, Stumm, letzter Sender, gewählte Liste |
| `epg-cache.json`, `epg-channels.json` | zwischengespeicherte Programmdaten |
| `logos/` | lokal zwischengespeicherte Senderlogos |

Alle Dateien werden atomar geschrieben. Eine beschädigte Datei wird als `*.corrupt-<Zeitstempel>` beiseitegelegt, und die App startet mit Standardwerten weiter. Zum Zurücksetzen löschst du einfach den Ordner `data`.

## Quellen und rechtlicher Hinweis

ColinTV ist ein reiner Player und liefert selbst keine Inhalte. Nutze ausschließlich Playlists mit **legalen, frei verfügbaren** Streams, zum Beispiel die frei empfangbaren Angebote öffentlich-rechtlicher und privater Sender.

Die voreingestellte iptv-org-Playlist sammelt öffentlich zugängliche Stream-Adressen. Einzelne Sender können zeitweise offline, regional gesperrt (Geoblocking) oder nur in geringer Auflösung verfügbar sein. Für die Rechtmäßigkeit selbst hinzugefügter Quellen bist du selbst verantwortlich.

Die Programmdaten stammen aus der eingetragenen XMLTV-Quelle (Standard: `https://iptv-epg.org/files/epg-de.xml.gz`). Unter **Einstellungen › Programm** lässt sich jede andere XMLTV-Adresse eintragen.

## Entwicklung

Voraussetzung ist Node.js 22 (LTS) oder neuer.

```bash
npm install
```

```bash
npm run dev
```

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Vite-Dev-Server und Electron mit Neustart bei Änderungen |
| `npm run build` | Renderer (Vite) nach `dist/`, Main und Preload (esbuild) nach `dist-electron/` |
| `npm start` | gebaute App starten |
| `npm test` | Unit-Tests (Vitest) |
| `npm run e2e` | baut und startet End-to-End-Tests mit Playwright (`_electron`); unter Linux ohne Display automatisch über `xvfb-run` |
| `npm run typecheck` / `npm run lint` | TypeScript (strict) und ESLint |
| `npm run icons` | Icons aus `assets/brand/icon.svg` neu erzeugen (Chromium für Playwright und ImageMagick nötig) |

Aufbau:

```
electron/   Main-Prozess: Fenster, Datenablage, Playlist- und EPG-Verarbeitung, Stream-Header, Logo-Cache, IPC
            Preload: typisierte API window.colintv über contextBridge
shared/     reine, testbare Logik und Typen (M3U-Parser, Nummerierung, EPG-Zuordnung, …)
src/        React-Renderer (CSS Modules, Design Tokens in src/styles/tokens.css)
tests/      Unit-Tests (tests/unit) und End-to-End-Tests (tests/e2e)
assets/     Originallogo und Icon-Vorlage
build/      erzeugte Icons für electron-builder
```

Sicherheit: Das Fenster läuft mit `contextIsolation`, `sandbox` und ohne `nodeIntegration`. `webSecurity` bleibt an, und eine Content-Security-Policy ist gesetzt. Netz, Dateien, Playlists und EPG laufen ausschließlich im Main-Prozess. Fehlende CORS-Header sowie Referer und User-Agent pro Sender setzt der Main-Prozess über `session.webRequest`.

## Windows-Build

```bash
npm run dist:win
```

Das Ergebnis liegt in `release/ColinTV-<Version>-portable.exe`. Der Build läuft unter Windows und unter Linux. Electron-builder bettet Icon und Versionsinfo auch ohne Wine ein. Eine Code-Signatur ist nicht eingerichtet (siehe Hinweis zu SmartScreen oben).

Zum Ausprobieren ohne Windows erzeugt `npm run dist:dir` eine ausgepackte App für das aktuelle System in `release/`. Der Praxistest `xvfb-run -a node tests/e2e/packaged.mjs` startet sie wie die portable .exe und prüft den Datenordner.
