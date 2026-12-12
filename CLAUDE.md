@AGENTS.md

Kernregeln
1. Responsiveness
- Jede Komponente wird mobile-first gebaut. Media Queries via min-width, aufsteigend.
- Breakpoints kommen aus zentralen Custom Properties bzw. der Breakpoint-Definition — keine losen Pixelwerte in einzelnen Modulen.
- Kein fixes width/height in px für Layout-Container. Stattdessen max-width, %, Flex/Grid, clamp().
- Nach jeder UI-Änderung gegen 375px, 768px und 1440px prüfen.
- Touch-Targets mindestens 44×44px.
- Keine horizontalen Overflows — lange Strings mit overflow-wrap / text-overflow abfangen.

2. Einheitliches Design
- Styling ausschließlich über .module.css. Kein Tailwind, keine Utility-Klassen, kein styled-components, keine Inline-Styles für statisches Styling.
- Ein CSS Module pro Komponente, direkt daneben: Button.tsx → Button.module.css.
- Design Tokens als CSS Custom Properties in der globalen Stylesheet-Ebene. Farben, Spacing, Radien, Schatten, Typografie nur über var(--token). Keine Hex-Werte, keine Magic Numbers in Komponenten-Modulen.
- Spacing folgt der 4px-Skala, abgebildet über Spacing-Tokens.
- Klassennamen im Modul in camelCase, semantisch benannt (.cardHeader, nicht .mt16).
- Vor dem Bauen einer neuen Komponente prüfen, ob es bereits eine passende gibt. Wiederverwenden statt duplizieren.
- Interaktive Elemente brauchen alle States: default, hover, focus-visible, active, disabled, loading.
- Dark Mode über Custom Properties, bei jeder neuen Komponente mitgedacht — nicht nachgereicht.
- Globale Styles nur für Reset, Tokens und Typografie-Basis. Alles andere ist scoped.

3. Versionierung
- Semantic Versioning (MAJOR.MINOR.PATCH) in der package.json.
- Conventional Commits: feat:, fix:, chore:, refactor:, docs:, style:, test:.
- CHANGELOG.md wird bei jeder Version aktualisiert (Added / Changed / Fixed / Removed).
- Feature-Branches statt direkter Commits auf main.
- Breaking Changes im Commit-Body mit BREAKING CHANGE: markieren.

4. Performance (Electron + Vite + React)
- Netz, Dateien, Playlist- und EPG-Verarbeitung laufen im Main-Prozess. Der Renderer ist reine UI und bekommt fertige Daten über die typisierte Preload-API (window.colintv).
- Renderer-State so lokal wie möglich halten; teure Ansichten (Guide, Einstellungen) via React.lazy nachladen.
- Bilder mit festen width/height bzw. über die vorhandenen Komponenten (ChannelLogo) einbinden; Sender-Logos kommen über das lokale Cache-Protokoll colintv-logo://.
- Fonts lokal über @fontsource-variable — keine externen Font-Requests, kein FOUT.
- Keine nativen Node-Module (portabel bleiben), keine Barrel-Imports großer Libraries.
- Vor dem Hinzufügen einer Dependency: Ist sie nötig? Wie groß ist sie? Gibt es eine native Lösung?
- Große Datenmengen (EPG) nur gestreamt verarbeiten und dem Renderer nur Ausschnitte schicken.
- Bundle-Größe im Blick behalten; bei spürbarem Zuwachs kurz begründen oder Alternative vorschlagen.
- Sicherheit: contextIsolation an, nodeIntegration aus, sandbox an, webSecurity nie global abschalten.

5. TypeScript
- strict: true. Wird nicht gelockert.
- Kein any. Wenn der Typ unbekannt ist: unknown plus Narrowing.
- Kein @ts-ignore. Wenn es unvermeidbar ist: @ts-expect-error mit einer Zeile Begründung direkt darüber.
- Keine unbegründeten Type Assertions (as). Type Guards bevorzugen.
- Kein ! (Non-null Assertion) ohne echten Grund — lieber explizit prüfen.
- Props-Typen exportieren, wenn die Komponente wiederverwendbar ist.
- Rückgabetypen bei exportierten Funktionen explizit annotieren.
- Keine impliziten any in Callbacks oder Destructuring.

6. Arbeitsweise
- Bei Unklarheiten nachfragen statt raten.
- Bestehende Patterns im Projekt übernehmen, keine neuen Konventionen ohne Absprache einführen.
- Änderungen so klein wie möglich halten.