# Changelog

Alle nennenswerten Änderungen an ColinTV. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionierung nach [SemVer](https://semver.org/lang/de/).

## [Unreleased]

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
