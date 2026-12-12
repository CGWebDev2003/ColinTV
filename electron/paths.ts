import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Datenordner: COLINTV_DATA_DIR (Tests) > neben der portablen .exe > neben dem AppImage > userData.
 * Die portable .exe setzt PORTABLE_EXECUTABLE_DIR, die AppImage-Laufzeit APPIMAGE (Pfad der .AppImage-Datei).
 * Die macOS-App nutzt userData (~/Library/Application Support/ColinTV/data): Neben ColinTV.app liegt meist
 * /Applications, und eine aus dem Download gestartete App läuft von einem schreibgeschützten Ort.
 */
export function resolveDataDir(env: NodeJS.ProcessEnv, userData: string): string {
  if (env.COLINTV_DATA_DIR) return env.COLINTV_DATA_DIR;
  if (env.PORTABLE_EXECUTABLE_DIR) return path.join(env.PORTABLE_EXECUTABLE_DIR, 'data');
  if (env.APPIMAGE) return path.join(path.dirname(env.APPIMAGE), 'data');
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
