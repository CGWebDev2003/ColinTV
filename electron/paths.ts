import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Datenordner: COLINTV_DATA_DIR (Tests) > userData/data. Die Installer legen das Programm in einen Ordner,
 * in den die App nicht schreiben soll; die Daten liegen deshalb im Benutzerprofil:
 * Windows %APPDATA%\\ColinTV\\data, macOS ~/Library/Application Support/ColinTV/data, Linux ~/.config/ColinTV/data.
 */
export function resolveDataDir(env: NodeJS.ProcessEnv, userData: string): string {
  if (env.COLINTV_DATA_DIR) return env.COLINTV_DATA_DIR;
  return path.join(userData, 'data');
}

/** Legt den Datenordner an und prüft Schreibrechte; sonst (z. B. schreibgeschützter Stick) Fallback. */
export async function ensureWritableDataDir(preferred: string, fallback: string): Promise<string> {
  for (const dir of [preferred, fallback]) {
    try {
      await mkdir(dir, { recursive: true });
      const probe = path.join(dir, `.write-test-${process.pid}`);
      await writeFile(probe, '');
      await rm(probe, { force: true });
      return dir;
    } catch {
      // nächsten Kandidaten versuchen
    }
  }
  throw new Error('Kein beschreibbarer Datenordner gefunden');
}
