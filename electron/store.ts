import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Eine JSON-Datei mit Defaults, Validierung und atomarem Schreiben (tmp-Datei + rename).
 * Schreibvorgänge pro Datei werden serialisiert; der letzte gewinnt.
 */
export class JsonStore<T> {
  private queue: Promise<void> = Promise.resolve();
  private seq = 0;

  constructor(
    private readonly file: string,
    private readonly defaults: () => T,
    private readonly validate: (value: unknown) => value is T,
  ) {}

  async load(): Promise<T> {
    let raw: string;
    try {
      raw = await readFile(this.file, 'utf8');
    } catch {
      return this.defaults();
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (this.validate(parsed)) return parsed;
    } catch {
      // fällt durch: Datei beiseitelegen
    }
    await this.quarantine();
    return this.defaults();
  }

  save(value: T): Promise<void> {
    const json = JSON.stringify(value, null, 2);
    const id = ++this.seq;
    const run = async (): Promise<void> => {
      await mkdir(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp-${process.pid}-${id}`;
      await writeFile(tmp, json, 'utf8');
      await rename(tmp, this.file);
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async quarantine(): Promise<void> {
    const target = `${this.file}.corrupt-${Date.now()}`;
    try {
      await rename(this.file, target);
    } catch {
      // Datei verschwunden oder nicht umbenennbar – Defaults reichen.
    }
  }
}
