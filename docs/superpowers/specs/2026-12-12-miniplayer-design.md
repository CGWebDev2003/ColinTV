# Miniplayer – Design

**Stand:** 2026-12-12 · freigegeben im Gespräch („Ja, leg los“)

## Wozu

Fernsehen nebenbei: Das laufende Bild soll klein und obenauf weiterlaufen, während man in anderen Programmen arbeitet, statt das große Fenster zu belegen.

## Ziele

- Taste in der Player-Leiste neben „Vollbild“ und Taste **P** schalten den Miniplayer ein und aus.
- Das ColinTV-Fenster schrumpft auf ein 16:9-Bild (Inhalt 400 × 225 px), unten rechts im Arbeitsbereich des aktuellen Bildschirms. Kopfzeile und Senderliste verschwinden. Das Fenster bleibt über allen anderen Programmen.
- Bei Mausbewegung erscheinen Senderplatz, Logo und Name sowie „Großes Fenster“ und „Stumm“. Nach 3 s ohne Bewegung blenden sie wieder aus, wie im großen Fenster.
- ↑/↓, Ziffern, Enter, Backspace, M und +/− funktionieren weiter. Die Einblendung beim Umschalten ist kleiner.
- Verschieben durch Ziehen am Bild. Größe an den Rändern ändern, das Bild bleibt 16:9. Position und Größe merkt sich ColinTV (`miniBounds` in `state.json`).
- Doppelklick, **Esc**, **P** oder „Großes Fenster“ stellen das große Fenster mit alter Größe, Position und Maximierung wieder her.
- Der Stream läuft ohne Unterbrechung und ohne neuen Verbindungsaufbau weiter.

## Nicht-Ziele

- Kein Start im Miniplayer: ColinTV startet immer im großen Fenster.
- Kein Guide, keine Einstellungen, keine Senderliste und kein Vollbild im Miniplayer: F, G und S sind dort ohne Wirkung.
- Keine globalen Tastenkürzel: Die Tastatur wirkt nur, wenn das Miniplayer-Fenster aktiv ist.

## Anti-Ziele

- Ein Neuladen oder Ruckeln des Streams beim Umschalten.
- Ein Miniplayer, der außerhalb des sichtbaren Bildschirms landet (z. B. nach dem Abstecken eines Monitors).

## Einschränkungen

- Electron kann den Fensterrahmen nach dem Erstellen nicht entfernen. Der Miniplayer behält deshalb die schmale Titelleiste des Systems. Sie bringt Schließen und Minimieren mit, ein eigener Schließen-Knopf entfällt. *(Abweichung vom besprochenen Design, eigene Entscheidung)*
- Unter Linux mit Wayland unterstützt das System weder „immer obenauf“ noch das Verschieben per Programm (Electron-Doku). Größe und Bedienung funktionieren, das Verschieben geht dort über die Titelleiste.
- Projektregeln aus `CLAUDE.md`: CSS Modules mit Tokens, mobile-first, strict TypeScript, Main-Prozess besitzt Fenster und Dateien, Renderer spricht nur über `window.colintv`.

## Ansätze

| Ansatz | Vorteil | Nachteil |
| --- | --- | --- |
| **A: Hauptfenster wechselt in einen Mini-Modus** (gewählt) | Gleiches `<video>`, kein Neuladen; volle Kontrolle über Einblendung und Bedienung; Zappen bleibt | Titelleiste bleibt sichtbar; Fenster-Logik im Main-Prozess |
| B: Bild-im-Bild von Chromium (`requestPictureInPicture`) | Sehr wenig Code, rahmenlos | Keine eigene Oberfläche: kein Sendername, keine Einblendung, Ziffernwahl unmöglich; Verhalten je nach Plattform |
| C: Zweites, rahmenloses Fenster | Nur das Bild, ohne Titelleiste | Stream lädt neu (zweite HLS-Sitzung, Unterbrechung); Zustand in zwei Renderern doppelt |

Gewählt: **A**. Nur A erfüllt „ohne Unterbrechung“ und „Bedienung wie im großen Fenster“ zugleich.

## Umsetzung (Entscheidungen)

- **Main-Prozess** (`electron/miniPlayer.ts`): `enter()` merkt sich die normalen Fensterbounds und die Maximierung, verlässt Vollbild/Maximierung, setzt kleinere Mindestgröße, `setAspectRatio(16/9)`, `setAlwaysOnTop(true, 'floating')`, nicht maximierbar, und setzt die Mini-Bounds. `exit()` macht alles rückgängig. Bounds-Rechnung als reine, getestete Funktionen.
- **Mini-Bounds:** gespeicherte Bounds, eingepasst in den Arbeitsbereich des passenden Bildschirms; sonst Standard (400 × 225 Inhalt, 24 px Abstand unten rechts). Gespeichert beim Verschieben/Ändern der Größe (entprellt) und beim Verlassen.
- **Ziehen am Bild:** Der Renderer meldet Zeigerbewegungen ab 4 px als Versatz in Bildschirmkoordinaten (`mini.dragStart()`, `mini.dragMove(dx, dy)`, `mini.dragEnd()`), der Main-Prozess verschiebt das Fenster ab den Start-Bounds und behält die Größe bei.
- **Preload-API:** `window.colintv.mini.set(on): Promise<boolean>` plus die drei Drag-Aufrufe.
- **Renderer:** Hook `useMiniPlayer` im `Shell` (wie `useFullscreen`), `data-mini` am App-Raster. `PlayerControls` zeigt „Miniplayer (P)“ bzw. „Großes Fenster (P)“ anstelle von „Vollbild“. `Osd` bekommt eine kompakte Darstellung. Neue Icons `miniPlayer` und `miniPlayerExit`.
- **Tastatur:** P schaltet um, Esc verlässt zuerst die Zifferneingabe, dann den Miniplayer, dann das Vollbild.
- **Version:** 1.2.0 mit CHANGELOG, README (Funktionen, Tasten, `state.json`) und Tastenübersicht in Einstellungen › Info.

## Dem Umsetzenden überlassen

- Genaue Icon-Pfade, Mindestgröße des Mini-Fensters (mindestens zwei 44-px-Tasten plus Sendername), Entprellzeit beim Speichern.
