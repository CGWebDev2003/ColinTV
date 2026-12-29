# Changelog

Alle nennenswerten Änderungen an ColinTV. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionierung nach [SemVer](https://semver.org/lang/de/).

## [Unreleased]

### Changed
- Entwicklung und Builds laufen über [Vitron](https://vitron.tada5hi.net) statt über eigene Skripte: `npm run dev` und `npm run dist:*` heißen wie bisher. Dafür ist Node.js 24.15 oder neuer nötig.
- Die gepackte App lädt ihre Oberfläche von `http://vitron.localhost` (nur innerhalb der App erreichbar) statt über `file://`.
- Die electron-builder-Einstellungen liegen in `electron-builder.yml` statt in `package.json`.
- Die End-to-End-Tests starten die gepackte App.

### Removed
- `npm run build` und `npm start`. `npm run dist:dir` baut und packt die App nach `release/`.

## [2.0.0] – 2026-12-12

### Added
- Windows-Installer: `npm run dist:win` erzeugt `release/ColinTV-<Version>-Setup.exe`. Ein Doppelklick installiert ColinTV ohne Rückfragen und ohne Administratorrechte für den eigenen Benutzer, legt Verknüpfungen auf dem Desktop und im Startmenü an und startet die App. Deinstallieren über die Windows-Einstellungen.
- Linux-Installer: `npm run dist:linux` erzeugt `release/ColinTV-<Version>-amd64.deb` für Debian, Ubuntu und Mint. Das Paket legt einen Startmenü-Eintrag und den Befehl `colintv` an und richtet die Chromium-Sandbox samt AppArmor-Profil (Ubuntu ab 24.04) ein.
- Automatische Releases mit GitHub Actions (`.github/workflows/release.yml`): Jeder Pull Request baut die Installer für Windows, macOS und Linux auf eigenen Servern und hängt sie als Artefakte an. Kommt nach `main` eine Version, für die es noch kein Tag gibt, entsteht der Release `v<Version>` mit allen Installern und dem Abschnitt aus diesem CHANGELOG.
- Kopplungsdialog der Fernbedienung in zwei Schritten: Ein zweiter QR-Code öffnet die Fernbedienungs-App auf dem Handy (zum Ablegen auf dem Home-Bildschirm), der bisherige QR-Code und der Zahlencode koppeln.

### Changed
- Die Daten liegen jetzt immer im Benutzerprofil: Windows `%APPDATA%\ColinTV\data`, macOS `~/Library/Application Support/ColinTV/data`, Linux `~/.config/ColinTV/data`. Updates und Deinstallieren lassen sie unberührt. Die README beschreibt, wie man die Daten der portablen Version übernimmt.
- Der Praxistest `tests/e2e/packaged.mjs` prüft die ausgepackte App und das Programm aus dem .deb-Paket (`deb`) statt der portablen Varianten.

### Removed
- Portable Windows-.exe und Linux-AppImage. Ihre Daten im Ordner `data` neben der Programmdatei liest ColinTV nicht mehr (`PORTABLE_EXECUTABLE_DIR` und `APPIMAGE` werden ignoriert).

## [1.4.0] – 2026-12-12

### Added
- macOS-Build: `npm run dist:mac` erzeugt auf einem Mac `release/ColinTV-<Version>-arm64.dmg` (Apple-Chip) und `release/ColinTV-<Version>-x64.dmg` (Intel), lauffähig ab macOS 13. Die App ist ad hoc signiert und nicht notarisiert; die Daten liegen in `~/Library/Application Support/ColinTV/data`.
- macOS-Icon `build/icon.icns` (16–1024 px) im Apple-Raster mit Rand um die Kachel. `npm run icons` erzeugt es mit.
- Menüleiste unter macOS (ColinTV, Bearbeiten, Fenster) auf Deutsch, damit ⌘C, ⌘V und ⌘A in Eingabefeldern sowie ⌘H, ⌘M, ⌘W und ⌘Q funktionieren. Ohne Ansicht-Menü, also ohne Neuladen und Entwicklerwerkzeuge. Windows und Linux bleiben ohne Menü.
- Die macOS-App erklärt in der Abfrage zum lokalen Netzwerk (ab macOS 15), wofür sie es braucht: für die direkte Verbindung zum Handy als Fernbedienung.
- README: Installation unter macOS mit Hinweisen zum ersten Start ohne Notarisierung.

## [1.3.1] – 2026-12-12

### Fixed
- Standardadresse der Fernbedienungs-App korrigiert: `https://colin-tv-remote.vercel.app` statt der nicht vorhandenen `https://colintv-remote.vercel.app`. Koppeln mit der voreingestellten Adresse schlug bisher mit 404 fehl.

## [1.3.0] – 2026-12-12

### Added
- Handy als Fernbedienung: Das Handy-Symbol in der Kopfzeile öffnet einen Dialog mit QR-Code und sechsstelligem Code (10 Minuten gültig). Mit der Fernbedienungs-App [ColinTV Remote](https://github.com/CGWebDev2003/ColinTV-Remote) (PWA) gekoppelt, steuert das Handy ColinTV: Steuerkreuz mit OK, Zurück, Programm +/−, Lautstärke, Stumm, Vollbild, Miniplayer, Programmguide, Senderliste, letzter Sender und Ziffern. Es zeigt die laufende und die nächste Sendung und die Senderliste der aktiven Liste zum Antippen, auch zum Wechseln der Favoritenliste.
- Der Fernbedienungs-Server vermittelt nur den Verbindungsaufbau (Kopplungscode, Verbindungsangebot). Tasten, Zustand und Senderliste gehen über einen verschlüsselten WebRTC-Datenkanal direkt zwischen Handy und PC. ColinTV fragt den Server nur ab, solange ein Handy gekoppelt oder der Kopplungsdialog offen ist.
- Gekoppelte Handys erhalten einen eigenen Schlüssel und verbinden sich beim nächsten Öffnen von selbst. In `remote.json` steht nur dessen SHA-256-Hash. Ein Code gilt nach 5 Fehlversuchen nicht mehr.
- Einstellungen › Fernbedienung: gekoppelte Handys mit Status („Verbunden“, „Zuletzt verbunden“), Handy entfernen (trennt sofort), Handy koppeln und die Adresse der Fernbedienungs-App (`remoteUrl` in `settings.json`, Standard `https://colintv-remote.vercel.app`; ältere Dateien bleiben gültig).
- E2E-Test für die Fernbedienung mit nachgebautem Server und einem Handy im zweiten Fenster.

### Changed
- ColinTV bietet für WebRTC seine echten LAN-Adressen an statt verschleierter mDNS-Namen, damit Handys im selben WLAN direkt verbinden können.
- Neue Abhängigkeit `uqr` (rund 28 KB, ohne native Teile) erzeugt den QR-Code im Main-Prozess.

## [1.2.0] – 2026-12-12

### Added
- Miniplayer: Die neue Taste in der Player-Leiste oder **P** verkleinert das Fenster auf ein 16:9-Bild (400 × 225 px) unten rechts auf dem Bildschirm, das über allen anderen Programmen bleibt. Kopfzeile und Senderliste verschwinden, der Stream läuft ohne Unterbrechung und ohne Neuladen weiter. Bei Mausbewegung erscheinen Sender, „Stumm“ und „Großes Fenster“. Zappen, Ziffern, Stumm und Lautstärke funktionieren weiter, die Einblendung beim Umschalten ist kleiner. Das Fenster lässt sich am Bild verschieben und an den Rändern im Seitenverhältnis 16:9 vergrößern. Position und Größe bleiben erhalten (`miniBounds` in `state.json`, ältere Dateien bleiben gültig). Doppelklick, **Esc**, **P** oder „Großes Fenster“ stellen das große Fenster mit alter Größe, Position und Maximierung wieder her. Aus dem Vollbild heraus verlässt der Miniplayer zuerst das Vollbild.
- Tastenübersicht unter Einstellungen › Info nennt **P** für den Miniplayer.

## [1.1.0] – 2026-12-12

### Added
- Fallback-Liste: `npm run fallback` lädt die Playlists von Kodinerds, Free-TV und iptv-org (Land per `--country de|at|ch`, weitere per `--source`), fasst sie pro Sender zusammen und prüft jede Stream-Adresse auf Erreichbarkeit. Ergebnis: `colintv-<land>.m3u` zum Import, mit der besten Adresse pro Sender und den übrigen als Ausweich-Adressen, `alle-adressen-<land>.m3u` mit allen Adressen in Rangfolge und `bericht-<land>.json` mit dem Prüfergebnis. Regionalfenster wie „WDR Köln“ bleiben eigene Sender.
- Automatischer Fallback: Ein Sender kann mehrere Adressen haben (`#COLINTV-FALLBACK`-Zeilen in der Playlist, wie sie `npm run fallback` schreibt; andere Player überlesen sie). Startet eine Adresse nicht oder bricht sie ab, wechselt der Player sofort zur nächsten, mit deren eigenem Referer und User-Agent. Erst wenn in drei Runden alle Adressen versagt haben, gilt der Sender als offline. Die Adresse, die zuletzt lief, wird in `channels.json` gemerkt und beim nächsten Einschalten zuerst versucht. Ältere `channels.json` bleiben gültig. Einstellungen › Quellen zeigt, wie viele Sender Ausweich-Adressen haben.
- Die Senderliste lässt sich ein- und ausklappen, über die Taste links in der Kopfzeile oder mit **S**. Der Player nutzt dann das ganze Fenster. Der Zustand bleibt nach einem Neustart erhalten (`sidebarCollapsed` in `state.json`, ältere Dateien bleiben gültig). Im Vollbild blendet **S** die Liste als Overlay ein und aus.
- Linux-Build: `npm run dist:linux` erzeugt `release/ColinTV-<Version>-x86_64.AppImage`. Die Daten liegen im Ordner `data` neben dem AppImage. Der Praxistest `tests/e2e/packaged.mjs appimage` startet das AppImage und prüft Datenordner und Renderer-Sicherheit. Die Chromium-Sandbox bleibt an. Der Starter des AppImage schaltet sie nur ab, wenn das System keine User-Namespaces erlaubt (z. B. Ubuntu ab 24.04).
- README mit Screenshots, Installation für Windows und Linux, Anleitung zur Fallback-Liste und allen Befehlen. `tests/e2e/readme-screens.mjs` erzeugt die Screenshots neu.

### Fixed
- Im Programmguide schimmern Sendungen nicht mehr durch die Senderspalte der aktiven Zeile.
- Ohne Favoritenliste stehen Programm und Einstellungen in der Kopfzeile wieder rechts statt direkt neben dem Logo.
- Ein zweiter Start, während ColinTV schon läuft, holt nur das laufende Fenster nach vorn und legt keine Dateien mehr im Datenordner an. Vorher lief der Start der zweiten Instanz kurz an, bevor sie sich beendete.

## [1.0.0] – 2026-12-12

### Added
- Portabler Windows-Build: `npm run dist:win` erzeugt `release/ColinTV-1.0.0-portable.exe` (x64, ohne Installation). Die Daten liegen im Ordner `data` neben der .exe.
- App-Icon nach dem ColinTV-Logo (TV-Rahmen mit Antennen, Play-Dreieck, Swoosh) als `build/icon.ico` (16–256 px) und `build/icon.png`. `npm run icons` erzeugt die Icons aus `assets/brand/icon.svg` neu.
- Praxistest für den gepackten Build (`tests/e2e/packaged.mjs`): startet die App wie die portable .exe und prüft Datenordner und Renderer-Sicherheit.
- README auf Deutsch: Funktionen, Bedienung und Tastenkürzel, Datenordner, Quellen und rechtlicher Hinweis, EPG-Quelle, Entwicklung und Build.

### Changed
- Alle Laufzeitpakete werden gebündelt (Vite und esbuild). Die gepackte App enthält deshalb kein `node_modules`, und das App-Archiv ist rund 1,4 MB groß.

### Fixed
- Benennt die Quelle einen Sender um (z. B. „ZDF (720p)“ → „ZDF (1080p)“), bleiben Senderplatz, Ausblendung, Favoriten, EPG-Zuordnung und „letzter Sender“ erhalten. Der Sender wird über eine eindeutige tvg-id, die Stream-Adresse oder den bereinigten Namen wiedererkannt.
- Wird eine Quelle entfernt, während sie noch lädt, bleiben keine verwaisten Sender zurück.
- Direkte Mediendateien (MP4, WebM, MP3, AAC …) spielen ab, statt von der Content-Security-Policy blockiert und als „Offline“ markiert zu werden.
- Esc schließt Details und Guide auch dann, wenn der Fokus nicht im Dialog liegt.

## [0.4.0] – 2026-12-12

### Added
- Einblendung (OSD) beim Umschalten und beim Start: Senderplatz, Logo, Name, laufende Sendung mit Uhrzeit und Fortschritt, nächste Sendung. Blendet nach der eingestellten Dauer aus (2–10 Sekunden, Einstellungen › Info).
- Tastatur wie eine Fernbedienung: ↑/↓ Sender wechseln, Zifferneingabe (1, 2 → Platz 12 nach kurzer Pause, Enter sofort), F Vollbild, M stumm, G Programm, Backspace letzter Sender, +/− Lautstärke, Esc zurück. Ein freier oder ausgeblendeter Platz meldet „Platz N nicht belegt“.
- Im Vollbild holt die Maus am linken Rand die Senderliste als Overlay herein.
- Hinweis, wenn die Programmdaten nicht geladen werden konnten.
- Übersicht der Tastenkürzel unter Einstellungen › Info.

### Changed
- Senderwechsel blendet schneller ein (unter 200 ms).

### Fixed
- Lange Sendernamen verdrängen das „Offline“-Kennzeichen nicht mehr.

## [0.3.0] – 2026-12-12

### Added
- Programmguide (EPG) aus einer XMLTV-Quelle (.xml oder .xml.gz), voreingestellt: iptv-epg.org Deutschland. Die Datei wird gestreamt verarbeitet; gespeichert werden nur Sendungen der eigenen Sender (`data/epg-cache.json`).
- Automatische Aktualisierung beim Start, wenn die Daten älter als 24 Stunden sind, danach stündliche Prüfung; bei Fehlern bleiben die alten Daten erhalten.
- Zuordnung über tvg-id und Sendernamen, dazu manuelle Zuordnung pro Sender (Einstellungen › Programm).
- Senderliste zeigt laufende Sendung mit Restzeit und Fortschrittsbalken sowie die nächste Sendung.
- Guide-Ansicht als Raster: Tagesauswahl (heute bis +7 Tage), „Jetzt“-Taste, Zeitachse, Jetzt-Linie, Senderspalte; Bedienung mit Maus und Pfeiltasten.
- Detailansicht einer Sendung mit Zeit, Folge, Kategorie und Beschreibung sowie „Sender einschalten“.

### Changed
- Formulare für Adressen zeigen eigene deutsche Fehlermeldungen statt der Browser-Hinweise.

## [0.2.0] – 2026-12-12

### Added
- Senderplätze frei belegen: Sender per Drag & Drop am Griff verschieben, Wunschnummer eintippen oder mit Alt + ↑/↓ verschieben (Einstellungen › Sender).
- Sender ein- und ausblenden, mit Suche und Filtern (Alle, Sichtbar, Ausgeblendet, Offline); per IP-Adresse ausgeblendete Sender sind gekennzeichnet.
- Favoritenlisten: Stern in der Senderliste (legt beim ersten Mal „Favoriten“ an), Listen anlegen, umbenennen, löschen, befüllen und per Drag & Drop sortieren (Einstellungen › Favoriten).
- Listenwahl in der Kopfzeile; Umschalten bleibt innerhalb der gewählten Liste.

### Changed
- Einstellungen öffnen mit dem Reiter „Sender“; der Hintergrund ist bei offenem Dialog nicht bedienbar (inert).
- Auf schmalen Fenstern rückt die Listenwahl in eine eigene Zeile unter die Kopfzeile.
- `npm run e2e` baut die App vor den Tests neu.

### Fixed
- Kein horizontaler Überlauf mehr bei 375 px, wenn Favoritenlisten vorhanden sind.

## [0.1.0] – 2026-12-12

### Added
- Electron-Grundgerüst mit sandboxed Renderer (contextIsolation, kein nodeIntegration, strikte CSP) und typisierter Preload-API.
- M3U-Import per URL oder Datei, mehrere Quellen; liest tvg-id, tvg-name, tvg-logo, group-title, http-referrer/http-user-agent und #EXTVLCOPT.
- Startquelle iptv-org Deutschland; Einträge mit nackter IP-Adresse werden beim Import ausgeblendet.
- Player mit hls.js: Referer/User-Agent pro Sender und fehlende CORS-Header über session.webRequest.
- Erkennung defekter Streams: zwei Neuversuche (1 s, 3 s), danach Status „offline“; vorübergehende 4xx-Antworten bei Segmenten werden wiederholt.
- Lautstärke, Stumm, Vollbild; letzter Sender wird gemerkt und beim Start abgespielt.
- Lokale Datenhaltung als JSON in `data/` (neben der portablen .exe bzw. in userData), atomare Schreibvorgänge.
- Logo-Cache in `data/logos` über das Protokoll `colintv-logo://`.
- Einstellungen mit Quellenverwaltung und Info-Bereich.

### Changed
- Next.js-Gerüst durch Electron + Vite + React + TypeScript ersetzt.
