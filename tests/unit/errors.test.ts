import { describe, expect, it } from 'vitest';
import { ipcErrorMessage } from '../../src/lib/errors';

describe('ipcErrorMessage', () => {
  it('entfernt den Electron-Präfix', () => {
    const err = new Error("Error invoking remote method 'colintv:settings:update': Error: Bitte eine gültige Adresse eingeben (http:// oder https://)");
    expect(ipcErrorMessage(err)).toBe('Bitte eine gültige Adresse eingeben (http:// oder https://)');
  });

  it('lässt normale Meldungen unverändert und hat einen Fallback', () => {
    expect(ipcErrorMessage(new Error('Kaputt'))).toBe('Kaputt');
    expect(ipcErrorMessage('x')).toBe('Unbekannter Fehler');
  });
});
