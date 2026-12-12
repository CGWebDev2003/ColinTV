import path from 'node:path';

/**
 * Datenordner: COLINTV_DATA_DIR (Tests) > neben der portablen .exe > userData.
 */
export function resolveDataDir(env: NodeJS.ProcessEnv, userData: string): string {
  if (env.COLINTV_DATA_DIR) return env.COLINTV_DATA_DIR;
  if (env.PORTABLE_EXECUTABLE_DIR) return path.join(env.PORTABLE_EXECUTABLE_DIR, 'data');
  return path.join(userData, 'data');
}
