import { describe, expect, it } from 'vitest';
import { parseXmltvTime } from '../../shared/xmltv-time';

describe('parseXmltvTime', () => {
  it('liest UTC-Zeitstempel', () => {
    expect(parseXmltvTime('20261211090000 +0000')).toBe(Date.UTC(2026, 11, 11, 9, 0, 0));
  });

  it('berücksichtigt positive und negative Offsets', () => {
    expect(parseXmltvTime('20261211100000 +0100')).toBe(Date.UTC(2026, 11, 11, 9, 0, 0));
    expect(parseXmltvTime('20261211043000 -0430')).toBe(Date.UTC(2026, 11, 11, 9, 0, 0));
    expect(parseXmltvTime('20261211100000+0100')).toBe(Date.UTC(2026, 11, 11, 9, 0, 0));
  });

  it('behandelt fehlenden Offset als UTC und erlaubt fehlende Sekunden', () => {
    expect(parseXmltvTime('20261211090000')).toBe(Date.UTC(2026, 11, 11, 9, 0, 0));
    expect(parseXmltvTime('202612110930')).toBe(Date.UTC(2026, 11, 11, 9, 30, 0));
  });

  it('gibt bei ungültigen Werten null zurück', () => {
    expect(parseXmltvTime('')).toBeNull();
    expect(parseXmltvTime('heute')).toBeNull();
    expect(parseXmltvTime('20261311090000 +0000')).toBeNull();
    expect(parseXmltvTime('20261211250000 +0000')).toBeNull();
  });
});
