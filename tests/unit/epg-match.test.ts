import { describe, expect, it } from 'vitest';
import { buildEpgIndex, matchEpgId, normalizeId, normalizeName } from '../../shared/epg-match';

const index = buildEpgIndex([
  { id: '3sat.de', names: ['3sat', '3sat HD'] },
  { id: 'BRFernsehen.de', names: ['BR Fernsehen'] },
  { id: 'DasErste.de', names: ['Das Erste'] },
  { id: 'Arte.de@HD', names: ['arte'] },
]);

const ch = (tvgId: string, name = '', extra: { tvgName?: string; epgOverride?: string | null } = {}) => ({
  tvgId,
  name,
  tvgName: extra.tvgName ?? '',
  epgOverride: extra.epgOverride ?? null,
});

describe('normalizeId / normalizeName', () => {
  it('entfernt Feed, Ländersuffix und Sonderzeichen', () => {
    expect(normalizeId('3sat.de@SD')).toBe('3sat');
    expect(normalizeId('Das.Erste.de')).toBe('daserste');
    expect(normalizeId('ONE.de@HD')).toBe('one');
  });

  it('entfernt Klammerzusätze und HD aus Namen', () => {
    expect(normalizeName('BR Fernsehen (1080p)')).toBe('brfernsehen');
    expect(normalizeName('Das Erste HD [Geo-blocked]')).toBe('daserste');
    expect(normalizeName('HDTV')).toBe('hdtv');
  });
});

describe('matchEpgId', () => {
  it('ordnet über die exakte tvg-id zu', () => {
    expect(matchEpgId(ch('3sat.de'), index)).toBe('3sat.de');
  });

  it('matches 3sat.de@SD to 3sat.de', () => {
    expect(matchEpgId(ch('3sat.de@SD'), index)).toBe('3sat.de');
  });

  it('ordnet über die normalisierte ID zu', () => {
    expect(matchEpgId(ch('Das.Erste.de'), index)).toBe('DasErste.de');
    expect(matchEpgId(ch('arte.de'), index)).toBe('Arte.de@HD');
  });

  it('ordnet BR Fernsehen (1080p) über den display-name zu', () => {
    expect(matchEpgId(ch('', 'BR Fernsehen (1080p)'), index)).toBe('BRFernsehen.de');
    expect(matchEpgId(ch('unbekannt.de', 'Irgendwas', { tvgName: 'BR Fernsehen' }), index)).toBe('BRFernsehen.de');
  });

  it('lässt die manuelle Zuordnung gewinnen', () => {
    expect(matchEpgId(ch('3sat.de', '3sat', { epgOverride: 'DasErste.de' }), index)).toBe('DasErste.de');
  });

  it('liefert null ohne Treffer und bei leeren Werten', () => {
    expect(matchEpgId(ch('', ''), index)).toBeNull();
    expect(matchEpgId(ch('gibtsnicht.de', 'Gibt es nicht'), index)).toBeNull();
  });
});
