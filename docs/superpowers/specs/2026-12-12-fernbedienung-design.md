# Handy als Fernbedienung – Design

**Stand:** 2026-12-12 · Auftrag: „Geht das? Falls ja, dann bitte einfach bauen.“ – ohne Rückfragen gebaut; die Entscheidungen unten sind deshalb eigene Festlegungen.

## Wozu

ColinTV läuft am PC, oft am Fernseher oder auf dem zweiten Bildschirm. Statt Tastatur und Maus soll das Handy die Fernbedienung sein: koppeln über QR-Code oder Zahlencode, dann umschalten, Lautstärke, Senderliste.

## Ziele

- In ColinTV ein Knopf in der Kopfzeile („Handy als Fernbedienung“), der einen QR-Code und einen sechsstelligen Zahlencode zeigt.
- Die Fernbedienung ist eine PWA aus dem Repository **ColinTV-Remote** (Next.js): QR-Code mit der Kamera scannen oder Code eintippen, danach bleibt das Handy gekoppelt und verbindet sich beim nächsten Öffnen von selbst.
- Tasten wie auf einer Fernbedienung: Steuerkreuz mit OK, Zurück, Programm +/−, Lautstärke, Stumm, Vollbild, Miniplayer, Programmguide, Senderliste, letzter Sender, Ziffern.
- Das Handy zeigt, was läuft (Sender, Sendung, Fortschritt, danach), und die Senderliste der aktiven Liste zum Antippen, mit Suche und Favoritenlisten.
- Gekoppelte Handys stehen unter Einstellungen › Fernbedienung und lassen sich dort entfernen.

## Nicht-Ziele

- Keine Steuerung über das Internet von unterwegs (kein TURN-Server).
- Kein Abspielen auf dem Handy, keine Bildübertragung.
- Keine Konten oder Anmeldung.

## Anti-Ziele

- Ein Dienst, über den Tasten, Senderlisten oder Playlist-Adressen laufen.
- Ein Handy, das sich ohne Code vom Bildschirm koppeln kann, oder ein Schlüssel im Klartext auf der Platte.
- Dauerndes Abfragen eines Servers, obwohl niemand eine Fernbedienung benutzt.

## Ansätze

1. **Lokaler Server in ColinTV (WebSocket im WLAN):** am einfachsten, aber eine HTTPS-PWA darf kein `ws://` im LAN öffnen (Mixed Content), und ein selbst signiertes Zertifikat lehnt das Handy ab. Ohne HTTPS gibt es keine installierbare PWA.
2. **Relay über einen Cloud-Dienst:** funktioniert überall, aber jeder Tastendruck und die Senderliste laufen über fremde Server, mit Latenz.
3. **WebRTC-Datenkanal, Server nur zur Vermittlung (gewählt):** Die PWA liegt auf HTTPS (z. B. Vercel). Ihr Server vermittelt nur den Verbindungsaufbau über kleine Briefkästen. Danach sprechen Handy und ColinTV direkt und verschlüsselt (DTLS) miteinander im WLAN.

## Ablauf

- ColinTV hat eine feste Raum-ID (`remote.json`). Beim Koppeln holt der Main-Prozess vom Server einen Code (`POST /api/pairings`, 10 Minuten gültig) und baut den QR-Inhalt `<App-Adresse>/#pair=<raum>.<code>`. Raum und Code stehen im Fragment und erreichen den Server beim Öffnen nie.
- Das Handy löst einen eingetippten Code zum Raum auf (`GET /api/pairings/<code>`), legt ein WebRTC-Angebot in den Briefkasten des Raums und wartet in einem eigenen Briefkasten auf die Antwort.
- Der Main-Prozess fragt den Briefkasten nur ab, solange ein Handy gekoppelt oder der Kopplungsdialog offen ist (1 s beim Koppeln und kurz nach einer Trennung, sonst 5 s, verbunden 10 s, mit Backoff bei Fehlern). Der Renderer beantwortet das Angebot.
- Über den Datenkanal meldet sich das Handy mit dem Code (höchstens 5 Fehlversuche) oder später mit seinem Schlüssel. ColinTV vergibt beim Koppeln einen 256-Bit-Schlüssel und speichert nur dessen SHA-256-Hash.
- Tasten kommen als geprüfte Nachrichten an. Der Main-Prozess löst sie über `webContents.sendInputEvent` als echte Tastendrücke aus, so gelten dieselben Kürzel wie an der Tastatur und das Vollbild ist erlaubt. Senderwahl, Listenwahl und Lautstärke gehen direkt an den App-Zustand.
- ColinTV schickt den Zustand und die Senderliste der aktiven Liste (in Teilen zu 150 Sendern), nur wenn sich etwas ändert.

## Festlegungen ohne Rückfrage

- Server-Speicher: Vercel Runtime Cache (ohne Einrichtung), außerhalb von Vercel ein Speicher im Prozess. Codes und Briefkästen leben nur Minuten.
- Voreingestellte Adresse der App: `https://colin-tv-remote.vercel.app`, änderbar unter Einstellungen › Fernbedienung.
- STUN von Google und Cloudflare; Chromium-Schalter `WebRtcHideLocalIpsWithMdns` aus, damit ColinTV seine echten LAN-Adressen anbietet.
- QR-Code wird im Main-Prozess erzeugt (`uqr`, rund 28 KB, ohne native Teile).

## Was bleibt offen

- Netze, in denen Geräte sich nicht direkt sehen (Client-Isolation, Mobilfunk), bräuchten einen TURN-Server.
- iOS: Die Home-Bildschirm-App hat einen eigenen Speicher und kann QR-Codes nicht selbst scannen; dort einmal mit dem Zahlencode koppeln.
