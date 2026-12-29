<p align="center"><img src="assets/brand/colintv-logo-original.webp" alt="ColinTV" width="520"></p>

# ColinTV

ColinTV ist eine lokale Fernseh-App für Windows, macOS und Linux. Sie spielt legale, frei verfügbare TV-Livestreams aus M3U-Playlists (HLS/m3u8) ab. Du brauchst dafür weder VLC noch einen Server oder eine Cloud: Senderliste, Favoriten, Programmdaten und Logos liegen ausschließlich lokal in einem `data`-Ordner in deinem Benutzerprofil. Auf Wunsch wird dein Handy zur [Fernbedienung](#handy-als-fernbedienung).

![ColinTV mit Senderliste, laufendem Programm und Player](docs/screenshots/fernsehen.webp)

<sub>Alle Bilder zeigen statt einer echten Sendung ein Testbild. Die Programmdaten sind echt.</sub>

**Inhalt:** [Funktionen](#funktionen) · [Installation](#installation) · [Bedienung](#bedienung) · [Fernbedienung](#handy-als-fernbedienung) · [Einstellungen](#einstellungen) · [Fallback-Liste](#fallback-liste-ausweich-adressen-für-sender) · [Datenordner](#datenordner) · [Rechtliches](#quellen-und-rechtlicher-hinweis) · [Entwicklung](#entwicklung)

## Funktionen

### Fernsehen und Umschalten

- **Player:** Vollbild, Lautstärke und Stumm. Steuerung und Mauszeiger blenden sich nach 3 Sekunden ohne Bewegung aus.
- **Miniplayer:** Die Taste neben „Vollbild“ oder **P** verkleinert ColinTV auf ein kleines Bild unten rechts, das über allen anderen Programmen bleibt. So siehst du nebenbei fern, während du anderswo arbeitest. Der Stream läuft dabei ohne Unterbrechung weiter. Du verschiebst das Bild mit der Maus und änderst seine Größe an den Rändern, das Seitenverhältnis bleibt 16:9. Position und Größe merkt sich ColinTV. Zappen, Ziffern, Stumm und Lautstärke funktionieren auch im Miniplayer, solange er das aktive Fenster ist. Doppelklick, **Esc**, **P** oder „Großes Fenster“ holen das große Fenster zurück. Unter Linux mit Wayland erlaubt das System nicht, dass sich ein Fenster selbst obenauf hält oder verschiebt. Dort bleibt der Miniplayer ein normales kleines Fenster, das du über die Titelleiste verschiebst.
- **Einblendung beim Umschalten:** Senderplatz, Logo, laufende Sendung mit Fortschritt und die nächste Sendung.
- **Zappen wie mit der Fernbedienung:** Pfeiltasten, Senderplatz per Ziffern, Backspace für den letzten Sender (siehe [Bedienung](#bedienung)).
- **Automatischer Fallback:** Hat ein Sender mehrere Adressen (zum Beispiel aus der [Fallback-Liste](#fallback-liste-ausweich-adressen-für-sender)), wechselt der Player sofort zur nächsten, wenn eine Adresse nicht startet oder während der Sendung abbricht. Die Adresse, die zuletzt lief, versucht ColinTV beim nächsten Einschalten zuerst.
- **Defekte Streams:** Haben alle Adressen eines Senders versagt, folgen zwei kurze Neuversuche. Danach ist der Sender als „Offline“ markiert.
- **Start mit dem letzten Sender:** Lautstärke, Stumm, gewählte Liste, der zuletzt gesehene Sender und der Zustand der Senderliste bleiben erhalten.

![Einblendung beim Umschalten mit Senderplatz, Logo und laufender Sendung](docs/screenshots/umschalten.webp)

### Senderliste

- **Programm auf einen Blick:** Zu jedem Sender stehen die laufende Sendung mit Restzeit und Fortschrittsbalken und die nächste Sendung.
- **Ein- und ausklappen:** Die Taste ganz links in der Kopfzeile oder die Taste **S** blendet die Senderliste aus. Der Player nutzt dann das ganze Fenster. Der Zustand bleibt auch nach einem Neustart erhalten.
- **Im Vollbild** holt die Maus am linken Rand (oder **S**) die Senderliste als Overlay herein.
- **Schmale Fenster:** Unter 1024 px Breite steht die Liste unter dem Player.

![Eingeklappte Senderliste: der Player füllt das ganze Fenster](docs/screenshots/senderliste-eingeklappt.webp)

### Programmguide (EPG)

- **Guide-Ansicht:** Raster mit Zeitachse und Sendern als Zeilen, Tagesauswahl (heute bis +7 Tage), „Jetzt“-Taste und Details zu jeder Sendung.
- **XMLTV-Quelle:** `.xml` oder `.xml.gz`, voreingestellt ist [iptv-epg.org](https://iptv-epg.org) für Deutschland. Die Datei wird beim Start aktualisiert, wenn sie älter als 24 Stunden ist, und gestreamt verarbeitet. Gespeichert werden nur Sendungen deiner Sender.
- **Zuordnung:** Die App ordnet die Sender automatisch über `tvg-id` und Sendernamen zu. Sender, die nicht passen, ordnest du von Hand zu.

![Programmguide mit Zeitachse und Sendungen pro Sender](docs/screenshots/programmguide.webp)

### Senderplätze, Favoriten und Quellen

- **Playlists:** M3U per Adresse oder Datei importieren, mehrere Quellen gleichzeitig. Gelesen werden `tvg-id`, `tvg-name`, `tvg-logo`, `group-title` und `#EXTVLCOPT` (`http-referrer`, `http-user-agent`). Beim ersten Start ist die Deutschland-Playlist von [iptv-org](https://github.com/iptv-org/iptv) eingetragen.
- **Senderplätze:** Reihenfolge per Drag & Drop, Wunschnummer eintippen oder mit Alt + ↑/↓ verschieben. Sender lassen sich aus- und wieder einblenden. Einträge, deren Stream über eine nackte IP-Adresse läuft, werden beim Import automatisch ausgeblendet.
- **Favoritenlisten:** beliebig viele Listen anlegen, umbenennen, sortieren und in der Kopfzeile umschalten. Das Zappen bleibt innerhalb der gewählten Liste.
- **Fallback-Liste:** Ein Skript sammelt Ausweich-Adressen aus mehreren freien Playlists und prüft, welche erreichbar sind. ColinTV wechselt bei einem Ausfall automatisch dorthin (siehe [Fallback-Liste](#fallback-liste-ausweich-adressen-für-sender)).

<p>
  <img src="docs/screenshots/einstellungen-sender.webp" alt="Einstellungen › Sender: Plätze vergeben, sortieren und ausblenden" width="49%">
  <img src="docs/screenshots/einstellungen-favoriten.webp" alt="Einstellungen › Favoriten: Liste „Nachrichten“ mit vier Sendern" width="49%">
</p>

### Handy als Fernbedienung

- **Koppeln:** Das Handy-Symbol oben rechts in der Kopfzeile öffnet „Handy als Fernbedienung“ mit zwei Schritten. Der erste QR-Code öffnet die Fernbedienungs-App auf dem Handy, damit du sie über „Zum Home-Bildschirm“ als App ablegen kannst. Im zweiten Schritt koppelst du: zweiten QR-Code mit der Handykamera scannen oder in der Fernbedienungs-App den sechsstelligen Code eintippen (10 Minuten gültig). Liegt die Fernbedienung als App auf dem Home-Bildschirm, nimm den Code, denn der QR-Code öffnet den Browser. Danach bleibt das Handy gekoppelt und verbindet sich beim nächsten Öffnen von selbst.
- **Tasten wie auf einer Fernbedienung:** Steuerkreuz mit OK, Zurück, Programm +/−, Lautstärke (Tasten und Regler), Stumm, Vollbild, Miniplayer, Programmguide, Senderliste, letzter Sender und Ziffern. Gedrückt halten wiederholt Pfeile, Lautstärke und Programm.
- **Auf dem Handy sichtbar:** Sender, laufende Sendung mit Fortschritt, die nächste Sendung und die Senderliste der aktiven Liste zum Antippen, mit Suche und Umschalten zwischen „Alle Sender“ und den Favoritenlisten.
- **Direkt im WLAN:** Die Fernbedienung ist eine Web-App ([ColinTV Remote](https://github.com/CGWebDev2003/ColinTV-Remote)), die sich auf den Home-Bildschirm legen lässt. Ihr Server vermittelt nur den Verbindungsaufbau. Danach gehen Tasten, Zustand und Senderliste verschlüsselt und direkt zwischen Handy und PC (WebRTC). ColinTV fragt den Server nur, solange ein Handy gekoppelt oder der Kopplungsdialog offen ist.
- **Voraussetzung:** Handy und PC im selben Netz. Gäste-WLANs, in denen sich Geräte nicht sehen, und Mobilfunk funktionieren nicht.
- **Verwalten:** Unter **Einstellungen › Fernbedienung** stehen alle gekoppelten Handys. Entfernen trennt das Handy sofort, es muss sich dann neu koppeln. Dort lässt sich auch die Adresse einer selbst betriebenen Fernbedienungs-App eintragen (Standard: `https://colin-tv-remote.vercel.app`).

<p>
  <img src="docs/screenshots/fernbedienung-koppeln.webp" alt="Dialog „Handy als Fernbedienung“: QR-Code zum Öffnen der Fernbedienung, QR-Code zum Koppeln und Zahlencode" width="64%">
  <img src="docs/screenshots/fernbedienung-handy.webp" alt="Fernbedienung auf dem Handy: laufende Sendung, Lautstärke, Steuerkreuz und Funktionstasten" width="22%">
</p>

### Fenstergröße

Die Oberfläche passt sich vom schmalen Fenster bis zum großen Monitor an.

<img src="docs/screenshots/schmales-fenster.webp" alt="ColinTV im schmalen Fenster: Player oben, Senderliste darunter" width="300">

## Installation

Die Installer für Windows, macOS und Linux liegen unter [Releases](https://github.com/CGWebDev2003/ColinTV/releases/latest):

| System | Datei | Datenordner |
| --- | --- | --- |
| Windows 10/11 (x64) | `ColinTV-<Version>-Setup.exe` | `%APPDATA%\ColinTV\data` |
| macOS 13 oder neuer, Apple-Chip (M1 und neuer) | `ColinTV-<Version>-arm64.dmg` | `~/Library/Application Support/ColinTV/data` |
| macOS 13 oder neuer, Intel-Prozessor | `ColinTV-<Version>-x64.dmg` | `~/Library/Application Support/ColinTV/data` |
| Linux (x64): Debian, Ubuntu, Mint | `ColinTV-<Version>-amd64.deb` | `~/.config/ColinTV/data` |

Du kannst die Installer auch selbst bauen (siehe [Selbst bauen](#selbst-bauen)).

### Windows

1. `ColinTV-<Version>-Setup.exe` doppelklicken.
2. ColinTV installiert sich ohne Rückfragen für deinen Benutzer, legt Verknüpfungen auf dem Desktop und im Startmenü an und startet. Administratorrechte brauchst du nicht.

Ein Update installierst du genauso: Die neue Setup.exe ersetzt die alte Version, deine Daten bleiben. Entfernen geht über **Einstellungen → Apps → Installierte Apps → ColinTV → Deinstallieren**. Der Datenordner bleibt dabei erhalten.

Der Installer ist nicht digital signiert. Windows SmartScreen kann deshalb beim ersten Start „Der Computer wurde durch Windows geschützt“ anzeigen. Über **Weitere Informationen → Trotzdem ausführen** startest du ihn.

### macOS

Welche Datei du brauchst, steht unter **Apple-Menü → Über diesen Mac**: Bei „Chip: Apple M…“ nimmst du `arm64.dmg`, bei „Prozessor: Intel“ `x64.dmg`.

1. Die .dmg-Datei doppelklicken.
2. Im geöffneten Fenster **ColinTV** auf den Ordner **Programme** ziehen.
3. ColinTV aus dem Ordner Programme oder über Launchpad starten.

Die App ist nur ad hoc signiert und nicht von Apple notarisiert, weil dafür ein kostenpflichtiges Apple-Entwicklerkonto nötig ist. Hast du die .dmg-Datei aus dem Internet geladen, blockiert macOS deshalb den ersten Start mit „„ColinTV“ kann nicht geöffnet werden …“. So startest du sie trotzdem:

- **macOS 15 (Sequoia) und neuer:** Meldung mit **Fertig** schließen, dann **Systemeinstellungen → Datenschutz & Sicherheit** öffnen, ganz nach unten scrollen und bei „ColinTV wurde blockiert“ auf **Dennoch öffnen** klicken. Danach mit dem Passwort bestätigen.
- **macOS 13 und 14:** Im Ordner Programme mit gedrückter Ctrl-Taste auf ColinTV klicken, **Öffnen** wählen und im Dialog noch einmal **Öffnen** klicken.

Das ist nur beim ersten Start nötig. Hast du die .dmg-Datei auf deinem eigenen Mac gebaut (siehe [Selbst bauen](#selbst-bauen)), erscheint die Meldung nicht.

**Startet nicht?**

- **„ColinTV ist beschädigt und kann nicht geöffnet werden“:** Die Datei wurde unterwegs verändert oder nicht auf einem Mac gebaut. Im Terminal entfernst du die Download-Markierung, danach startet die App:

  ```bash
  xattr -dr com.apple.quarantine /Applications/ColinTV.app
  ```

- **Fernbedienung verbindet nicht:** Ab macOS 15 fragt ColinTV beim ersten Koppeln, ob es Geräte im lokalen Netzwerk finden darf. Erlaube das, sonst erreicht das Handy ColinTV nicht direkt. Nachträglich schaltest du es unter **Systemeinstellungen → Datenschutz & Sicherheit → Lokales Netzwerk** ein.

Die Daten liegen in `~/Library/Application Support/ColinTV/data`. Im Finder öffnest du den Ordner über **Gehe zu → Gehe zum Ordner …** (⇧⌘G) und den Pfad. Kopieren und Einsetzen funktionieren wie gewohnt mit ⌘C und ⌘V, ⌘Q beendet ColinTV.

### Linux

Das .deb-Paket passt zu Debian, Ubuntu, Linux Mint und anderen Systemen mit `apt`. Im Dateimanager installierst du es per Doppelklick über die Softwareverwaltung, im Terminal so:

```bash
sudo apt install ./ColinTV-*-amd64.deb
```

Danach steht ColinTV im Startmenü, im Terminal startet es mit `colintv`. Ein Update installierst du genauso, entfernen geht mit `sudo apt remove colintv`. Der Datenordner `~/.config/ColinTV/data` bleibt dabei erhalten.

ColinTV läuft in der Chromium-Sandbox. Das Paket richtet sie bei der Installation passend zum System ein, unter Ubuntu ab 24.04 auch das nötige AppArmor-Profil.

### Umstieg von der portablen Version

Bis Version 1.4 gab es eine portable .exe und ein AppImage. Ihre Daten lagen im Ordner `data` direkt neben der Programmdatei. Die installierte Version liest sie dort nicht mehr. Damit Sender, Favoriten und gekoppelte Handys erhalten bleiben:

1. ColinTV installieren und einmal starten, dann wieder beenden.
2. Den Inhalt des alten `data`-Ordners in den neuen Datenordner kopieren und vorhandene Dateien ersetzen. Unter Windows öffnest du ihn mit **Win + R** und `%APPDATA%\ColinTV\data`, unter Linux liegt er in `~/.config/ColinTV/data`.
3. ColinTV starten.

### Erster Start

Beim ersten Start lädt ColinTV die Startplaylist von iptv-org und danach die Programmdaten. Das dauert je nach Verbindung einige Sekunden. Danach läuft der erste Sender.

### Selbst bauen

Du brauchst [Node.js](https://nodejs.org) 22 (LTS) oder neuer und [Git](https://git-scm.com).

```bash
git clone https://github.com/CGWebDev2003/ColinTV.git
```

```bash
cd ColinTV
```

```bash
npm install
```

Dann unter Windows:

```bash
npm run dist:win
```

Oder unter Linux:

```bash
npm run dist:linux
```

Oder auf einem Mac:

```bash
npm run dist:mac
```

Das Ergebnis liegt im Ordner `release/`: `ColinTV-<Version>-Setup.exe`, `ColinTV-<Version>-amd64.deb` oder für macOS `ColinTV-<Version>-arm64.dmg` (Apple-Chip) und `ColinTV-<Version>-x64.dmg` (Intel). Jeder Installer entsteht auf seinem eigenen System. Unter Linux und macOS lässt sich der Windows-Installer nur mit installiertem [Wine](https://www.winehq.org) bauen, die .dmg nur auf einem Mac (sie braucht die Apple-Werkzeuge `hdiutil` und `codesign`). Die macOS-App ist ad hoc signiert, ohne Apple-Entwicklerkonto. Eine Code-Signatur mit Zertifikat und eine Notarisierung sind nicht eingerichtet.

### Automatische Releases

Du musst die Installer nicht selbst bauen. Das erledigt GitHub Actions (`.github/workflows/release.yml`) auf je einem Windows-, macOS- und Linux-Server:

- **Pull Request:** Tests laufen, alle Installer werden gebaut und hängen als Download am Lauf (Reiter **Actions** → Lauf → **Artifacts**). So lassen sie sich vor dem Mergen testen. Sie bleiben 14 Tage abrufbar.
- **Merge nach `main` mit neuer Version:** Steht in `package.json` eine Version, für die es noch keinen Release gibt, entsteht der Release `v<Version>` mit allen Installern. Der Text kommt aus dem passenden Abschnitt in `CHANGELOG.md`.
- **Merge ohne neue Version:** Es passiert nichts.

Für einen neuen Release reicht also: Version in `package.json` erhöhen, Abschnitt in `CHANGELOG.md` schreiben, Pull Request mergen.

## Bedienung

Alles geht mit der Maus und mit der Tastatur. Die Übersicht der Tastenkürzel findest du auch in der App unter **Einstellungen › Info**.

| Taste | Funktion |
| --- | --- |
| ↑ / ↓ | Sender wechseln (innerhalb der gewählten Liste) |
| 0 – 9 | Senderplatz wählen: 1, 2 → Platz 12 nach kurzer Pause, **Enter** sofort |
| Backspace | Zurück zum letzten Sender |
| S | Senderliste ein- und ausblenden (im Vollbild als Overlay) |
| F | Vollbild an/aus |
| P | Miniplayer an/aus |
| M | Stumm an/aus |
| + / − | Lautstärke |
| G | Programmguide öffnen/schließen |
| Esc | Zurück: schließt Details, Guide, Einstellungen oder verlässt Miniplayer oder Vollbild |

Im Guide bewegst du dich mit den Pfeiltasten von Sendung zu Sendung. **Enter** öffnet die Details.

Ein freier oder ausgeblendeter Platz meldet „Platz N nicht belegt“. Der Sender wechselt dann nicht.

Mit dem Handy als Fernbedienung lösen die Tasten dieselben Kürzel aus (siehe [Handy als Fernbedienung](#handy-als-fernbedienung)).

## Einstellungen

Das Zahnrad oben rechts öffnet die Einstellungen.

- **Sender:** Plätze vergeben und sortieren, Sender aus- und einblenden, suchen und filtern.
- **Favoriten:** Listen anlegen, befüllen, sortieren, umbenennen und löschen.
- **Programm:** XMLTV-Adresse eintragen, jetzt aktualisieren, Sender manuell zuordnen.
- **Quellen:** Playlists per Adresse oder Datei hinzufügen, neu laden oder entfernen.
- **Fernbedienung:** Handy koppeln, gekoppelte Handys sehen und entfernen, Adresse der Fernbedienungs-App.
- **Info:** Dauer der Einblendung, Tastenkürzel, Version und Datenordner.

## Fallback-Liste: Ausweich-Adressen für Sender

Einzelne Stream-Adressen fallen immer wieder aus oder sind regional gesperrt. Oft gibt es für denselben Sender aber weitere Adressen in anderen freien Playlists. Das Skript `npm run fallback` sammelt sie und prüft, welche erreichbar sind. ColinTV nutzt die Ausweich-Adressen dann automatisch:

1. Es lädt mehrere Playlists mit frei empfangbaren Sendern (siehe Tabelle unten).
2. Es fasst die Einträge pro Sender zusammen, über `tvg-id` und den bereinigten Sendernamen. Regionalfenster wie „WDR Köln“ bleiben eigene Sender.
3. Es prüft jede Adresse: Die HLS-Playlist und ihre erste Variante müssen abrufbar sein und Segmente enthalten. Referer und User-Agent aus der Quelle werden mitgeschickt.
4. Es sortiert die Adressen pro Sender und schreibt eine Playlist: die beste Adresse als Stream, die übrigen als Ausweich-Adressen.
5. In ColinTV wechselt der Player bei einem Ausfall sofort zur nächsten Adresse und merkt sich die, die läuft.

### Ausführen

Du brauchst das Repository mit `npm install` (siehe [Selbst bauen](#selbst-bauen)). Dann:

```bash
npm run fallback
```

Für Österreich oder die Schweiz hängst du das Land an:

```bash
npm run fallback -- --country at
```

Die Prüfung dauert etwa eine Minute. Danach liegen im Ordner `fallback/`:

| Datei | Inhalt |
| --- | --- |
| `colintv-de.m3u` | ein Eintrag pro Sender: beste Adresse plus Ausweich-Adressen, zum Import in ColinTV |
| `alle-adressen-de.m3u` | alle Adressen pro Sender in Rangfolge, zum Durchprobieren, zum Beispiel in VLC |
| `bericht-de.json` | Prüfergebnis jeder Adresse: erreichbar, HTTP-Status, Antwortzeit, Fehlergrund |

### In ColinTV verwenden

1. **Einstellungen › Quellen › Datei wählen …** und `fallback/colintv-de.m3u` auswählen. Unter der Quelle steht dann zum Beispiel „375 Sender · 38 mit Ausweich-Adressen“.
2. Die voreingestellte iptv-org-Quelle mit **Entfernen** löschen, sonst stehen die Sender doppelt in der Liste. Senderplätze und Favoriten gehören zur jeweiligen Quelle. Richte sie nach dem Wechsel deshalb einmal neu ein.
3. Fertig: Fällt eine Adresse aus, wechselt ColinTV von selbst. Während des Wechsels steht im Player zum Beispiel „ZDF: Adresse 2 von 3 wird versucht …“.
4. Ab und zu lohnt es sich, `npm run fallback` erneut auszuführen und bei der Quelle auf **Neu laden** zu klicken. Dann kommen neue Adressen dazu und tote fallen weg. Senderplätze, Favoriten, EPG-Zuordnung und die gemerkte Adresse bleiben dabei erhalten.

### Quellen und Rangfolge

| Vorrang | Quelle | Inhalt |
| --- | --- | --- |
| 1 | [Kodinerds IPTV](https://github.com/jnk22/kodinerds-iptv) | gepflegte Liste für DE/AT/CH, oft direkte Adressen der Sender |
| 2 | [Free-TV/IPTV](https://github.com/Free-TV/IPTV) | nur frei empfangbare Sender, pro Land |
| 3 | [iptv-org](https://github.com/iptv-org/iptv) | große Sammlung pro Land, mit Kategorien |
| 4 | eigene Quellen (`--source`) | weitere Playlists, per Adresse oder Datei |

Pro Sender stehen erreichbare Adressen vor ungeprüften und nicht erreichbaren. Danach entscheiden der Vorrang der Quelle, die Auflösung und die Antwortzeit. Adressen, die bei der Prüfung nicht erreichbar waren, kommen nur dann in die ColinTV-Liste, wenn für den Sender gar keine Adresse erreichbar war.

### Optionen

| Option | Bedeutung |
| --- | --- |
| `-c`, `--country <de\|at\|ch>` | Land (Standard: `de`) |
| `-o`, `--out <Ordner>` | Zielordner (Standard: `fallback`) |
| `-s`, `--source <URL\|Datei>` | weitere Playlist mit dem niedrigsten Vorrang, mehrfach möglich |
| `--no-check` | Adressen nicht prüfen, nur zusammenführen (schnell) |
| `--only-online` | Sender ohne erreichbare Adresse weglassen |
| `--keep-ip` | Adressen mit nackter IP-Adresse behalten (Standard: verworfen) |
| `--timeout <ms>` | Zeitlimit pro Adresse (Standard: 8000) |
| `--concurrency <n>` | gleichzeitige Prüfungen (Standard: 12) |

Optionen stehen nach `--`, zum Beispiel `npm run fallback -- --only-online --source meine-liste.m3u`.

**Hinweise:**

- **Geoblocking:** Viele Sender senden nur nach Deutschland, Österreich oder in die Schweiz. Führe das Skript deshalb in dem Land aus, in dem du fernsiehst. Sonst gelten gesperrte Adressen als nicht erreichbar.
- **Proxy:** Wenn alle Quellen mit einem Netzwerkfehler abbrechen und du hinter einem Proxy sitzt, startest du das Skript mit `NODE_USE_ENV_PROXY=1 npm run fallback`.
- Das Skript verwirft Webseiten wie YouTube- oder Twitch-Links, weil ColinTV nur Streams abspielt.

### Ausweich-Adressen in eigenen Playlists

Das Format kannst du auch in eigenen Playlists nutzen. Die Ausweich-Adressen stehen in Rangfolge zwischen `#EXTINF` und der Hauptadresse, jede mit optionalem `http-referrer` und `http-user-agent`:

```
#EXTINF:-1 tvg-id="ZDF.de" group-title="Allgemein",ZDF
#EXTVLCOPT:http-referrer=https://www.zdf.de/
#COLINTV-FALLBACK:https://ausweich.example/zdf/master.m3u8 http-referrer="https://ausweich.example/"
#COLINTV-FALLBACK:https://noch-eine.example/zdf.m3u8
https://haupt.example/zdf/master.m3u8
```

Andere Player wie VLC überlesen die `#COLINTV-FALLBACK`-Zeilen und spielen die Hauptadresse. ColinTV übernimmt höchstens 10 Ausweich-Adressen pro Sender und verwirft solche mit nackter IP-Adresse.

## Datenordner

| System | Ort |
| --- | --- |
| Windows | `%APPDATA%\ColinTV\data` |
| macOS | `~/Library/Application Support/ColinTV/data` |
| Linux | `~/.config/ColinTV/data` |

Das gilt für die installierte App, die ausgepackte App und die Entwicklung. Die Daten liegen im Benutzerprofil und nicht neben dem Programm, weil die Installer das Programm in einen Ordner legen, in den es nicht schreiben soll. Ein Update oder Deinstallieren lässt sie unberührt. Den tatsächlich verwendeten Pfad zeigt **Einstellungen › Info**.

Inhalt:

| Datei | Inhalt |
| --- | --- |
| `sources.json` | Playlist-Quellen |
| `channels.json` | Sender mit Platz, Sichtbarkeit, Status, EPG-Zuordnung, Ausweich-Adressen und der Adresse, die zuletzt lief |
| `favorites.json` | Favoritenlisten |
| `settings.json` | EPG-Adresse, Dauer der Einblendung und Adresse der Fernbedienungs-App |
| `remote.json` | Raum-ID für die Fernbedienung und gekoppelte Handys (Name, Zeitpunkte, nur der Hash ihres Schlüssels) |
| `state.json` | Lautstärke, Stumm, letzter Sender, gewählte Liste, Senderliste ein- oder ausgeklappt, Position und Größe des Miniplayers |
| `epg-cache.json`, `epg-channels.json` | zwischengespeicherte Programmdaten |
| `logos/` | lokal zwischengespeicherte Senderlogos |

Alle Dateien werden atomar geschrieben. Eine beschädigte Datei wird als `*.corrupt-<Zeitstempel>` beiseitegelegt, und die App startet mit Standardwerten weiter. Zum Zurücksetzen löschst du einfach den Ordner `data`.

## Quellen und rechtlicher Hinweis

ColinTV ist ein reiner Player und liefert selbst keine Inhalte. Nutze ausschließlich Playlists mit **legalen, frei verfügbaren** Streams, zum Beispiel die frei empfangbaren Angebote öffentlich-rechtlicher und privater Sender. Viele „Free IPTV“-Listen im Netz enthalten auch Pay-TV-Sender. Solche Streams abzurufen ist rechtswidrig, auch wenn sie öffentlich verlinkt sind.

Die voreingestellte iptv-org-Playlist und die Quellen der Fallback-Liste sammeln öffentlich zugängliche Stream-Adressen frei empfangbarer Sender. Einzelne Sender können zeitweise offline, regional gesperrt (Geoblocking) oder nur in geringer Auflösung verfügbar sein. Für die Rechtmäßigkeit selbst hinzugefügter Quellen bist du selbst verantwortlich.

Die Programmdaten stammen aus der eingetragenen XMLTV-Quelle (Standard: `https://iptv-epg.org/files/epg-de.xml.gz`). Unter **Einstellungen › Programm** lässt sich jede andere XMLTV-Adresse eintragen.

## Entwicklung

Voraussetzung ist Node.js 24.15 oder neuer.

```bash
npm install
```

```bash
npm run dev
```

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklung mit [Vitron](https://vitron.tada5hi.net): Vite-Dev-Server und Electron mit Neustart bei Änderungen |
| `npm test` | Unit-Tests (Vitest) |
| `npm run e2e` | packt die App (`dist:dir`) und startet End-to-End-Tests mit Playwright (`_electron`); unter Linux ohne Display automatisch über `xvfb-run` |
| `npm run typecheck` / `npm run lint` | TypeScript (strict) und ESLint |
| `npm run dist:win` | Windows-Installer (Setup.exe) nach `release/` |
| `npm run dist:linux` | Linux-Installer (.deb) nach `release/` |
| `npm run dist:mac` | macOS-.dmg für Apple-Chip (arm64) und Intel (x64) nach `release/`, nur auf einem Mac |
| `npm run dist:dir` | ausgepackte App für das aktuelle System nach `release/` |
| `npm run fallback` | Fallback-Liste bauen (siehe oben) |
| `npm run icons` | Icons aus `assets/brand/icon.svg` neu erzeugen, auch `build/icon.icns` für macOS (Chromium für Playwright und ImageMagick nötig) |

Aufbau:

```
electron/          Main-Prozess: Fenster, Datenablage, Playlist- und EPG-Verarbeitung, Stream-Header, Logo-Cache, IPC
                   Preload: typisierte API window.colintv über contextBridge
shared/            reine, testbare Logik und Typen (M3U-Parser, Nummerierung, EPG-Zuordnung, …)
src/               React-Renderer (CSS Modules, Design Tokens in src/styles/tokens.css)
scripts/           Build-Skripte; scripts/fallback/ enthält das Fallback-Skript (Quellen, Zusammenführen, Prüfen)
tests/             Unit-Tests (tests/unit) und End-to-End-Tests (tests/e2e)
assets/            Originallogo und Icon-Vorlage
vitron.config.mjs  Ordner und Port für Vitron; die Builds landen in .vitron/
electron-builder.yml  Einstellungen für die Installer
build/             erzeugte Icons für electron-builder
docs/screenshots/  Bilder für diese README
```

### Gepackte Builds testen

Die Praxistests starten die gebaute App wie ein Nutzer und prüfen den Datenordner und die Sicherheit des Renderers:

```bash
npm run dist:dir && xvfb-run -a node tests/e2e/packaged.mjs
```

```bash
npm run dist:linux && xvfb-run -a node tests/e2e/packaged.mjs deb
```

Der erste Test startet die ausgepackte App, der zweite das Programm aus dem .deb-Paket. Beide prüfen, dass die Daten im Benutzerprofil landen (im Test in einem leeren Ordner über `XDG_CONFIG_HOME`).

### Screenshots neu erzeugen

Das Skript lädt die iptv-org-Liste und die echten Programmdaten, ersetzt jeden Stream durch ein lokales Testbild und speichert die Bilder als WebP in `docs/screenshots/`. Nötig sind `xvfb-run`, ffmpeg und ImageMagick.

```bash
npm run dist:dir && xvfb-run -a --server-args="-screen 0 1920x1080x24" node tests/e2e/readme-screens.mjs
```

### Sicherheit

Das Fenster läuft mit `contextIsolation`, `sandbox` und ohne `nodeIntegration`. `webSecurity` bleibt an, und eine Content-Security-Policy ist gesetzt. Netz, Dateien, Playlists und EPG laufen ausschließlich im Main-Prozess. Fehlende CORS-Header sowie Referer und User-Agent pro Sender setzt der Main-Prozess über `session.webRequest`.

Handy als Fernbedienung: Der Renderer nimmt nur Verbindungen an, die der Main-Prozess vom Fernbedienungs-Server holt, und prüft jede Nachricht. Ein Handy meldet sich mit dem Zahlencode (nach 5 Fehlversuchen ungültig) oder mit seinem 256-Bit-Schlüssel, von dem ColinTV nur den SHA-256-Hash speichert. Tasten löst der Main-Prozess als echte Tastendrücke im ColinTV-Fenster aus, sie wirken also nur innerhalb von ColinTV.
