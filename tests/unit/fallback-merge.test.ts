import { describe, expect, it } from 'vitest';
import { parseM3u } from '../../shared/m3u';
import { buildReport, cleanName, groupEntries, heightOf, isPlayableUrl, playlistCandidates, rankCandidates, renderAllM3u, renderBestM3u, type Candidate, type SourceSpec } from '../../scripts/fallback/merge';
import { MAX_FALLBACKS } from '../../shared/streams';

const spec = (id: string, urlRank: number, extra: Partial<SourceSpec> = {}): SourceSpec => ({ id, label: id, url: `https://${id}.example/list.m3u`, groups: [], categories: true, urlRank, ...extra });

const iptvOrg = parseM3u(
  [
    '#EXTM3U',
    '#EXTINF:-1 tvg-id="ZDF.de@SD" tvg-logo="https://logo.example/zdf.png" group-title="General",ZDF',
    'https://restream.example/zdf/playlist.m3u8',
    '#EXTINF:-1 tvg-id="ZDF.de@HD" group-title="General",ZDF HD (540p)',
    'https://cdn.example/zdf-hd/playlist.m3u8',
    '#EXTINF:-1 tvg-id="Euronews.fr" group-title="News",Euronews',
    'https://www.youtube.com/euronews/live',
    '#EXTINF:-1 tvg-id="Lokal.de" group-title="Undefined",Lokal TV',
    'http://203.0.113.5/live.m3u8',
  ].join('\n'),
);

const kodinerds = parseM3u(
  [
    '#EXTM3U',
    '#EXTINF:-1 tvg-name="ZDF HD" tvg-id="ZDF.de" group-title="IPTV-DE",ZDF HD',
    'https://zdf.example/de/veryhigh/master.m3u8',
    '#EXTINF:-1 tvg-name="ORF 1" tvg-id="ORF1.at" group-title="IPTV-AT",ORF 1',
    'https://orf.example/orf1.m3u8',
    '#EXTINF:-1 tvg-name="ARD-alpha" tvg-id="ARD-alpha.de" group-title="IPTV-DE",ARD-alpha',
    'https://br.example/alpha.m3u8',
  ].join('\n'),
);

const freeTv = parseM3u(
  [
    '#EXTM3U',
    '#EXTINF:-1 tvg-name="ARD Alpha" tvg-id="ARDalpha.de" group-title="Germany",ARD Alpha Ⓖ',
    'https://br.example/alpha.m3u8',
    '#EXTINF:-1 tvg-name="ZDF" tvg-id="ZDF.de" group-title="Germany",ZDF Ⓖ',
    'http://zdf.example/de/veryhigh/master.m3u8',
    '#EXTINF:-1 tvg-name="Das Erste" tvg-id="DasErste.de" group-title="Germany",Das Erste Ⓖ',
    '#EXTVLCOPT:http-referrer=https://www.ardmediathek.de/',
    'https://daserste.example/master.m3u8',
  ].join('\n'),
);

const loaded = [
  { source: spec('iptv-org', 2), entries: iptvOrg },
  { source: spec('kodinerds', 0, { groups: ['IPTV-DE'], categories: false }), entries: kodinerds },
  { source: spec('free-tv', 1, { categories: false }), entries: freeTv },
];

const candidate = (over: Partial<Candidate>): Candidate => ({ url: 'https://x.example/a.m3u8', headers: {}, sourceId: 's', sourceLabel: 's', urlRank: 0, height: 0, check: null, ...over });

describe('Hilfsfunktionen', () => {
  it('bereinigt Namen von Auflösung, Hinweisen und Free-TV-Kennzeichen', () => {
    expect(cleanName('ZDF HD (540p) [Geo-blocked]')).toBe('ZDF HD');
    expect(cleanName('Das Erste Ⓖ')).toBe('Das Erste');
  });

  it('liest die Auflösung aus dem Namen', () => {
    expect(heightOf('ZDF (1080p)')).toBe(1080);
    expect(heightOf('ZDF HD')).toBe(0);
  });

  it('erkennt Webseiten und fremde Protokolle als nicht abspielbar', () => {
    expect(isPlayableUrl('https://www.youtube.com/euronews/live')).toBe(false);
    expect(isPlayableUrl('rtmp://live.example/app')).toBe(false);
    expect(isPlayableUrl('https://cdn.example/live.m3u8')).toBe(true);
  });
});

describe('groupEntries', () => {
  const { groups, skipped } = groupEntries(loaded, { keepIp: false });
  const byName = (name: string) => groups.find((g) => g.name === name);

  it('fasst einen Sender aus allen Quellen über tvg-id und Namen zusammen', () => {
    const zdf = byName('ZDF');
    expect(zdf?.candidates.map((c) => c.sourceId)).toEqual(['iptv-org', 'iptv-org', 'kodinerds']);
    expect(byName('ARD-alpha')?.candidates).toHaveLength(1);
  });

  it('übernimmt Name, tvg-id, Logo und Kategorie aus der ersten Quelle', () => {
    expect(byName('ZDF')).toMatchObject({ tvgId: 'ZDF.de@SD', logo: 'https://logo.example/zdf.png', category: 'General' });
  });

  it('übernimmt keine Kategorie aus Quellen ohne brauchbare Gruppen', () => {
    expect(byName('ARD-alpha')?.category).toBe('');
    expect(byName('Das Erste')?.category).toBe('');
  });

  it('zählt Duplikate (auch http/https), Webseiten und IP-Adressen als übersprungen', () => {
    expect(skipped).toEqual({ unsupported: 1, ip: 1, duplicate: 2 });
  });

  it('filtert Quellen nach Gruppe', () => {
    expect(groups.some((g) => g.name === 'ORF 1')).toBe(false);
  });

  it('behält Header wie den Referer pro Adresse', () => {
    expect(byName('Das Erste')?.candidates[0]?.headers).toEqual({ referrer: 'https://www.ardmediathek.de/' });
  });

  it('behält IP-Adressen auf Wunsch', () => {
    const kept = groupEntries(loaded, { keepIp: true });
    expect(kept.groups.some((g) => g.name === 'Lokal TV')).toBe(true);
    expect(kept.skipped.ip).toBe(0);
  });
});

describe('Regionalfenster', () => {
  const regional = [
    {
      source: spec('iptv-org', 2),
      entries: parseM3u(
        [
          '#EXTM3U',
          '#EXTINF:-1 tvg-id="WDRFernsehen.de@Koln",WDR Fernsehen (720p)',
          'https://org.example/wdr-koeln.m3u8',
          '#EXTINF:-1 tvg-id="WDRFernsehen.de@Aachen",WDR Fernsehen Aachen (720p) [Geo-blocked]',
          'https://org.example/wdr-aachen.m3u8',
          '#EXTINF:-1 tvg-id="MDRFernsehen.de@Thuringen",MDR Fernsehen Thuringen',
          'https://org.example/mdr-th.m3u8',
        ].join('\n'),
      ),
    },
    {
      source: spec('kodinerds', 0),
      entries: parseM3u(
        [
          '#EXTM3U',
          '#EXTINF:-1 tvg-id="WDRFernsehen.de" tvg-name="WDR HD",WDR HD',
          'https://kodi.example/wdr.m3u8',
          '#EXTINF:-1 tvg-id="WDRFernsehen.de" tvg-name="WDR HD",WDR Aachen HD',
          'https://kodi.example/wdr-aachen.m3u8',
          '#EXTINF:-1 tvg-id="WDRFernsehen.de" tvg-name="WDR HD",WDR Bonn HD',
          'https://kodi.example/wdr-bonn.m3u8',
          '#EXTINF:-1 tvg-id="MDRThuringen.de",MDR Thüringen HD',
          'https://kodi.example/mdr-th.m3u8',
        ].join('\n'),
      ),
    },
  ];
  const { groups } = groupEntries(regional, { keepIp: false });
  const urlsOf = (name: string) => groups.find((g) => g.name === name)?.candidates.map((c) => c.url);

  it('hält Regionalfenster getrennt, auch wenn eine Quelle dieselbe tvg-id für alle nutzt', () => {
    expect(groups.map((g) => g.name)).toEqual(['WDR Fernsehen', 'WDR Fernsehen Aachen', 'MDR Fernsehen Thuringen', 'WDR Bonn HD']);
  });

  it('übernimmt keinen tvg-name, den die Quelle für mehrere Fenster nutzt', () => {
    expect(groups.find((g) => g.name === 'WDR Bonn HD')?.tvgName).toBe('');
  });

  it('ordnet Fenster über den Namen zu – ohne „Fernsehen“ und mit einheitlichen Umlauten', () => {
    expect(urlsOf('WDR Fernsehen')).toEqual(['https://org.example/wdr-koeln.m3u8', 'https://kodi.example/wdr.m3u8']);
    expect(urlsOf('WDR Fernsehen Aachen')).toEqual(['https://org.example/wdr-aachen.m3u8', 'https://kodi.example/wdr-aachen.m3u8']);
    expect(urlsOf('MDR Fernsehen Thuringen')).toEqual(['https://org.example/mdr-th.m3u8', 'https://kodi.example/mdr-th.m3u8']);
  });
});

describe('rankCandidates', () => {
  it('stellt erreichbare Adressen vor ungeprüfte und nicht erreichbare', () => {
    const ranked = rankCandidates([
      candidate({ url: 'down', urlRank: 0, check: { ok: false, status: 404, ms: 10, reason: 'HTTP 404' } }),
      candidate({ url: 'unchecked', urlRank: 0 }),
      candidate({ url: 'up', urlRank: 5, check: { ok: true, status: 200, ms: 900, reason: null } }),
    ]);
    expect(ranked.map((c) => c.url)).toEqual(['up', 'unchecked', 'down']);
  });

  it('sortiert danach nach Quelle, Auflösung und Antwortzeit', () => {
    const ok = (ms: number) => ({ ok: true, status: 200, ms, reason: null });
    const ranked = rankCandidates([
      candidate({ url: 'slow', urlRank: 1, height: 720, check: ok(800) }),
      candidate({ url: 'fast', urlRank: 1, height: 720, check: ok(100) }),
      candidate({ url: 'hd', urlRank: 1, height: 1080, check: ok(900) }),
      candidate({ url: 'official', urlRank: 0, check: ok(950) }),
    ]);
    expect(ranked.map((c) => c.url)).toEqual(['official', 'hd', 'fast', 'slow']);
  });
});

describe('Ausgabe', () => {
  const { groups, skipped } = groupEntries(loaded, { keepIp: false });
  const zdf = groups.find((g) => g.name === 'ZDF');
  const kodiZdf = zdf?.candidates.find((c) => c.sourceId === 'kodinerds');
  const restream = zdf?.candidates.find((c) => c.url.startsWith('https://restream'));
  if (kodiZdf) kodiZdf.check = { ok: false, status: 403, ms: 50, reason: 'HTTP 403' };
  if (restream) restream.check = { ok: true, status: 200, ms: 120, reason: null };

  it('schreibt pro Sender genau einen Eintrag mit der besten Adresse – lesbar für ColinTV', () => {
    const best = parseM3u(renderBestM3u(groups));
    expect(best).toHaveLength(groups.length);
    const entry = best.find((e) => e.name === 'ZDF');
    expect(entry).toMatchObject({ url: 'https://restream.example/zdf/playlist.m3u8', tvgId: 'ZDF.de@SD', groupTitle: 'General' });
    expect(best.find((e) => e.name === 'Das Erste')?.headers).toEqual({ referrer: 'https://www.ardmediathek.de/' });
  });

  it('schreibt die übrigen erreichbaren oder ungeprüften Adressen als Ausweich-Adressen dazu', () => {
    const entry = parseM3u(renderBestM3u(groups)).find((e) => e.name === 'ZDF');
    // kodinerds war nicht erreichbar und fehlt deshalb; die ungeprüfte HD-Adresse kommt dazu.
    expect(entry?.fallbacks).toEqual([{ url: 'https://cdn.example/zdf-hd/playlist.m3u8', headers: {} }]);
    expect(renderBestM3u(groups)).toContain('#COLINTV-FALLBACK:https://cdn.example/zdf-hd/playlist.m3u8\nhttps://restream.example/zdf/playlist.m3u8');
  });

  it('nimmt nicht erreichbare Adressen nur, wenn für den Sender keine erreichbar war', () => {
    const down = (url: string): Candidate => candidate({ url, check: { ok: false, status: 503, ms: 10, reason: 'HTTP 503' } });
    expect(playlistCandidates([down('https://a.example/1.m3u8'), down('https://a.example/2.m3u8')]).map((c) => c.url)).toEqual(['https://a.example/1.m3u8', 'https://a.example/2.m3u8']);
    const many = Array.from({ length: MAX_FALLBACKS + 4 }, (_, i) => candidate({ url: `https://a.example/${i}.m3u8` }));
    expect(playlistCandidates(many)).toHaveLength(1 + MAX_FALLBACKS);
  });

  it('liest Ausweich-Adressen aus einer eigenen Quelle (z. B. einer früheren Fallback-Liste) wieder ein', () => {
    const previous = parseM3u(renderBestM3u(groups));
    const again = groupEntries([{ source: spec('vorher', 3), entries: previous }], { keepIp: false });
    expect(again.groups.find((g) => g.name === 'ZDF')?.candidates.map((c) => c.url)).toEqual(['https://restream.example/zdf/playlist.m3u8', 'https://cdn.example/zdf-hd/playlist.m3u8']);
  });

  it('listet alle Adressen pro Sender in Rangfolge und markiert nicht erreichbare', () => {
    const all = parseM3u(renderAllM3u(groups)).filter((e) => e.groupTitle === 'ZDF');
    expect(all.map((e) => e.name)).toEqual(['ZDF · 1/3 · iptv-org', 'ZDF · 2/3 · iptv-org', 'ZDF · 3/3 · kodinerds – nicht erreichbar']);
  });

  it('entfernt Anführungszeichen aus Attributen', () => {
    const quoted = groupEntries([{ source: spec('x', 0), entries: parseM3u('#EXTM3U\n#EXTINF:-1 tvg-logo="a" group-title="News",Sender "Eins"\nhttps://a.example/a.m3u8') }], { keepIp: false });
    const first = quoted.groups[0];
    if (first) first.tvgName = 'Sender "Eins"';
    expect(parseM3u(renderBestM3u(quoted.groups))[0]?.tvgName).toBe('Sender Eins');
  });

  it('baut einen Bericht mit Prüfergebnis pro Adresse', () => {
    const report = buildReport({ country: 'de', checked: true, sources: [], skipped, groups, now: new Date('2026-12-12T12:00:00Z') });
    const entry = report.channels.find((c) => c.name === 'ZDF');
    expect(report.generatedAt).toBe('2026-12-12T12:00:00.000Z');
    expect(entry?.online).toBe(true);
    expect(entry?.urls[0]).toMatchObject({ source: 'iptv-org', ok: true, status: 200, ms: 120 });
    expect(entry?.urls.at(-1)).toMatchObject({ source: 'kodinerds', ok: false, reason: 'HTTP 403' });
  });
});
