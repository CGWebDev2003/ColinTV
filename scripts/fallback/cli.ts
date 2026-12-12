// Kommandozeile der Fallback-Liste: Quellen laden, zusammenführen, prüfen, Dateien schreiben.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createFetchText } from '../../electron/playlist/fetch';
import { parseM3u } from '../../shared/m3u';
import { buildReport, groupEntries, isOnline, renderAllM3u, renderBestM3u, type LoadedSource, type ReportSource, type SourceSpec } from './merge';
import { checkStream, mapPool, type FetchFn } from './probe';
import { COUNTRIES, extraSource, isCountry, sourcesFor } from './sources';

const HELP = `ColinTV – Fallback-Liste bauen

Lädt mehrere Playlists mit frei empfangbaren Sendern (iptv-org, Kodinerds, Free-TV),
fasst sie pro Sender zusammen und prüft jede Stream-Adresse auf Erreichbarkeit.

Aufruf: npm run fallback -- [Optionen]

  -c, --country <de|at|ch>   Land (Standard: de)
  -o, --out <Ordner>         Zielordner (Standard: fallback)
  -s, --source <URL|Datei>   weitere Playlist, niedrigster Vorrang (mehrfach möglich)
      --no-check             Adressen nicht prüfen (schnell, nur zusammenführen)
      --only-online          Sender ohne erreichbare Adresse weglassen
      --keep-ip              Adressen mit nackter IP-Adresse behalten
      --timeout <ms>         Zeitlimit pro Adresse (Standard: 8000)
      --concurrency <n>      gleichzeitige Prüfungen (Standard: 12)
  -h, --help                 diese Hilfe

Ergebnis im Zielordner:
  colintv-<land>.m3u        ein Eintrag pro Sender: beste Adresse plus Ausweich-Adressen, zu denen
                            ColinTV automatisch wechselt (in ColinTV importieren)
  alle-adressen-<land>.m3u  alle Adressen pro Sender in Rangfolge (zum Durchprobieren, z. B. in VLC)
  bericht-<land>.json       Prüfergebnis jeder Adresse
`;

export interface CliOptions {
  country: string;
  out: string;
  sources: string[];
  check: boolean;
  onlyOnline: boolean;
  keepIp: boolean;
  timeoutMs: number;
  concurrency: number;
  help: boolean;
}

function positiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${name} muss eine positive ganze Zahl sein`);
  return n;
}

export function parseCli(argv: readonly string[]): CliOptions {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      country: { type: 'string', short: 'c' },
      out: { type: 'string', short: 'o' },
      source: { type: 'string', short: 's', multiple: true },
      'no-check': { type: 'boolean' },
      'only-online': { type: 'boolean' },
      'keep-ip': { type: 'boolean' },
      timeout: { type: 'string' },
      concurrency: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
    allowPositionals: false,
  });
  const country = (values.country ?? 'de').toLowerCase();
  if (!isCountry(country)) throw new Error(`Unbekanntes Land „${country}“ – möglich: ${Object.keys(COUNTRIES).join(', ')}`);
  const check = values['no-check'] !== true;
  if (!check && values['only-online']) throw new Error('--only-online braucht die Prüfung und passt nicht zu --no-check');
  return {
    country,
    out: values.out ?? 'fallback',
    sources: values.source ?? [],
    check,
    onlyOnline: values['only-online'] === true,
    keepIp: values['keep-ip'] === true,
    timeoutMs: positiveInt(values.timeout, 8000, '--timeout'),
    concurrency: positiveInt(values.concurrency, 12, '--concurrency'),
    help: values.help === true,
  };
}

const isHttp = (location: string): boolean => /^https?:\/\//i.test(location);

async function loadSource(source: SourceSpec, fetchText: (url: string) => Promise<string>): Promise<{ loaded: LoadedSource | null; report: ReportSource }> {
  try {
    const text = isHttp(source.url) ? await fetchText(source.url) : await readFile(source.url, 'utf8');
    const entries = parseM3u(text);
    return { loaded: { source, entries }, report: { id: source.id, label: source.label, url: source.url, entries: entries.length, error: null } };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    return { loaded: null, report: { id: source.id, label: source.label, url: source.url, entries: 0, error } };
  }
}

function progress(done: number, total: number): void {
  if (!process.stderr.isTTY) return;
  process.stderr.write(`\rPrüfe Adressen … ${done}/${total}`);
  if (done === total) process.stderr.write('\n');
}

export async function run(options: CliOptions, fetchFn: FetchFn = fetch, log: (line: string) => void = console.log): Promise<number> {
  const country = isCountry(options.country) ? options.country : 'de';
  const specs = [...sourcesFor(country), ...options.sources.map((s, i) => extraSource(s, i))];
  const fetchText = createFetchText(fetchFn);

  log(`Lade ${specs.length} Quellen für ${COUNTRIES[country].label} …`);
  const results = await Promise.all(specs.map((s) => loadSource(s, (url) => fetchText(url))));
  for (const { report } of results) log(`  ${report.label}: ${report.error ? `Fehler – ${report.error}` : `${report.entries} Einträge`}`);
  const loaded = results.flatMap((r) => (r.loaded ? [r.loaded] : []));
  if (loaded.length === 0) {
    log('Keine Quelle konnte geladen werden.');
    if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY) log('Hinweis: Hinter einem Proxy NODE_USE_ENV_PROXY=1 setzen.');
    return 1;
  }

  const { groups, skipped } = groupEntries(loaded, { keepIp: options.keepIp });
  const candidates = groups.flatMap((g) => g.candidates);
  log(`${groups.length} Sender mit ${candidates.length} Adressen (übersprungen: ${skipped.unsupported} Webseiten, ${skipped.ip} IP-Adressen, ${skipped.duplicate} Duplikate)`);

  if (options.check) {
    let done = 0;
    await mapPool(candidates, options.concurrency, async (c) => {
      c.check = await checkStream(fetchFn, c.url, c.headers, options.timeoutMs);
      progress(++done, candidates.length);
    });
  }

  const kept = options.onlyOnline ? groups.filter(isOnline) : groups;
  const outDir = path.resolve(options.out);
  await mkdir(outDir, { recursive: true });
  const files = {
    best: path.join(outDir, `colintv-${country}.m3u`),
    all: path.join(outDir, `alle-adressen-${country}.m3u`),
    report: path.join(outDir, `bericht-${country}.json`),
  };
  const report = buildReport({ country, checked: options.check, sources: results.map((r) => r.report), skipped, groups: kept, now: new Date() });
  await writeFile(files.best, renderBestM3u(kept), 'utf8');
  await writeFile(files.all, renderAllM3u(kept), 'utf8');
  await writeFile(files.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  if (options.check) {
    const online = groups.filter(isOnline).length;
    const withFallback = groups.filter((g) => g.candidates.filter((c) => c.check?.ok).length >= 2).length;
    const okUrls = candidates.filter((c) => c.check?.ok).length;
    log(`Erreichbar: ${okUrls} von ${candidates.length} Adressen · ${online} von ${groups.length} Sendern online · ${withFallback} Sender mit mindestens einer funktionierenden Ausweich-Adresse`);
  }
  log(`Geschrieben:\n  ${files.best}\n  ${files.all}\n  ${files.report}`);
  return 0;
}

export async function main(argv: readonly string[]): Promise<number> {
  let options: CliOptions;
  try {
    options = parseCli(argv);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    console.error('Hilfe: npm run fallback -- --help');
    return 2;
  }
  if (options.help) {
    console.log(HELP);
    return 0;
  }
  return run(options);
}
