// Quellen für die Fallback-Liste. Alle enthalten nur frei empfangbare Sender.
import type { SourceSpec } from './merge';

interface CountrySources {
  label: string;
  iptvOrg: string;
  kodinerds: string;
  freeTv: string;
}

export const COUNTRIES = {
  de: { label: 'Deutschland', iptvOrg: 'de', kodinerds: 'IPTV-DE', freeTv: 'germany' },
  at: { label: 'Österreich', iptvOrg: 'at', kodinerds: 'IPTV-AT', freeTv: 'austria' },
  ch: { label: 'Schweiz', iptvOrg: 'ch', kodinerds: 'IPTV-CH', freeTv: 'switzerland' },
} as const satisfies Record<string, CountrySources>;

export type Country = keyof typeof COUNTRIES;

export function isCountry(value: string): value is Country {
  return Object.hasOwn(COUNTRIES, value);
}

/**
 * Reihenfolge = Vorrang für Name, tvg-id und Logo (iptv-org zuerst, passend zur Startplaylist und zum EPG).
 * `urlRank` = Vorrang der Adressen: Kodinerds und Free-TV listen meist die offiziellen Adressen der Sender,
 * iptv-org zusätzlich Weiterverbreitungen.
 */
export function sourcesFor(country: Country): SourceSpec[] {
  const c = COUNTRIES[country];
  return [
    {
      id: 'iptv-org',
      label: 'iptv-org',
      url: `https://iptv-org.github.io/iptv/countries/${c.iptvOrg}.m3u`,
      groups: [],
      categories: true,
      urlRank: 2,
    },
    {
      id: 'kodinerds',
      label: 'Kodinerds',
      url: 'https://raw.githubusercontent.com/jnk22/kodinerds-iptv/master/iptv/clean/clean_tv.m3u',
      groups: [c.kodinerds],
      categories: false,
      urlRank: 0,
    },
    {
      id: 'free-tv',
      label: 'Free-TV',
      url: `https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_${c.freeTv}.m3u8`,
      groups: [],
      categories: false,
      urlRank: 1,
    },
  ];
}

/** Zusätzliche Playlist von der Kommandozeile: niedrigster Vorrang, alle Einträge. */
export function extraSource(url: string, index: number): SourceSpec {
  let label = url;
  try {
    label = new URL(url).hostname;
  } catch {
    // Dateipfad oder ungültige Adresse: Adresse selbst als Bezeichnung
  }
  return { id: `extra-${index + 1}`, label, url, groups: [], categories: true, urlRank: 3 + index };
}
