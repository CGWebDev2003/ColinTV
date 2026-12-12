/** Fehlermeldung aus einem abgelehnten IPC-Aufruf, ohne Electrons technischen Präfix. */
export function ipcErrorMessage(err: unknown): string {
  if (!(err instanceof Error)) return 'Unbekannter Fehler';
  return err.message.replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, '');
}
