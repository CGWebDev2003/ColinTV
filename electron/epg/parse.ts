import { pipeline, Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { SaxesParser } from 'saxes';
import type { Programme, XmltvChannelInfo } from '../../shared/types';
import { parseXmltvTime } from '../../shared/xmltv-time';

export const DESC_MAX_CHARS = 1200;
const FALLBACK_DURATION_MS = 60 * 60_000;

type Chunk = Uint8Array | string;

export interface XmltvParseOptions {
  /** Wird beim ersten `<programme>` mit allen Sendern der Datei aufgerufen. */
  wanted: (channels: XmltvChannelInfo[]) => Set<string>;
  from: number;
  to: number;
}

export interface XmltvResult {
  channels: XmltvChannelInfo[];
  programmes: Map<string, Programme[]>;
}

function toBuffer(chunk: Chunk): Buffer {
  return typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
}

/** Entpackt die Eingabe, wenn sie mit der gzip-Signatur (1f 8b) beginnt; sonst unverändert. */
export function maybeGunzip(input: AsyncIterable<Chunk>): Readable {
  async function* source(): AsyncGenerator<Buffer> {
    const it = input[Symbol.asyncIterator]();
    const first = await it.next();
    if (first.done === true) return;
    const head = toBuffer(first.value);
    let sourceError: unknown = null;
    async function* all(): AsyncGenerator<Buffer> {
      yield head;
      for (;;) {
        let next: IteratorResult<Chunk>;
        try {
          next = await it.next();
        } catch (err) {
          sourceError = err;
          throw err;
        }
        if (next.done === true) return;
        yield toBuffer(next.value);
      }
    }
    if (head[0] !== 0x1f || head[1] !== 0x8b) {
      yield* all();
      return;
    }
    const gunzip = createGunzip();
    pipeline(Readable.from(all()), gunzip, () => undefined);
    try {
      for await (const chunk of gunzip) {
        const data: unknown = chunk;
        if (Buffer.isBuffer(data)) yield data;
      }
    } catch {
      // Fehler der Quelle (z. B. Verbindungsabbruch) durchreichen, sonst ist das Archiv kaputt.
      throw sourceError ?? new Error('Die EPG-Datei ist beschädigt oder unvollständig');
    }
  }
  return Readable.from(source());
}

interface Draft {
  channel: string;
  start: number;
  stop: number | null;
  title: string;
  titleIsGerman: boolean;
  subTitle: string;
  desc: string;
  category: string;
  episodeOnscreen: string;
  episodeNs: string;
  icon: string;
}

function episodeFromXmltvNs(value: string): string {
  const [season = '', episode = ''] = value.split('.');
  const part = (s: string): number | null => {
    const n = Number.parseInt(s.split('/')[0]?.trim() ?? '', 10);
    return Number.isFinite(n) ? n + 1 : null;
  };
  const s = part(season);
  const e = part(episode);
  return [s !== null ? `S${s}` : '', e !== null ? `E${e}` : ''].filter(Boolean).join(' ');
}

function truncate(text: string): string {
  return text.length <= DESC_MAX_CHARS ? text : `${text.slice(0, DESC_MAX_CHARS - 1).trimEnd()}…`;
}

function nextStart(sorted: readonly Draft[], index: number): number | null {
  const start = sorted[index]?.start ?? 0;
  for (let j = index + 1; j < sorted.length; j++) {
    const candidate = sorted[j]?.start ?? start;
    if (candidate > start) return candidate;
  }
  return null;
}

function finish(drafts: Draft[], from: number, to: number): Programme[] {
  drafts.sort((a, b) => a.start - b.start);
  const out: Programme[] = [];
  drafts.forEach((d, i) => {
    const stop = d.stop ?? nextStart(drafts, i) ?? d.start + FALLBACK_DURATION_MS;
    if (stop <= from || d.start >= to) return;
    out.push({
      start: d.start,
      stop,
      title: d.title,
      subTitle: d.subTitle,
      desc: truncate(d.desc),
      category: d.category,
      episode: d.episodeOnscreen || episodeFromXmltvNs(d.episodeNs),
      icon: d.icon,
    });
  });
  return out;
}

/** Streamt eine XMLTV-Datei und behält nur Sendungen gewünschter Sender im Zeitfenster. */
export async function parseXmltv(input: AsyncIterable<Chunk>, opts: XmltvParseOptions): Promise<XmltvResult> {
  const parser = new SaxesParser();
  const channels: XmltvChannelInfo[] = [];
  const drafts = new Map<string, Draft[]>();
  let wanted: Set<string> | null = null;
  let root: string | null = null;
  let rootClosed = false;
  let channel: XmltvChannelInfo | null = null;
  let draft: Draft | null = null;
  let text: string | null = null;
  let textLang = '';
  let episodeSystem = '';

  parser.on('error', () => undefined); // tolerant: unbekannte Entities o. Ä. überspringen
  parser.on('opentag', (tag) => {
    const a = tag.attributes;
    if (root === null) {
      root = tag.name;
      if (root !== 'tv') throw new Error('Keine gültige XMLTV-Datei');
      return;
    }
    switch (tag.name) {
      case 'channel':
        channel = { id: a.id ?? '', names: [] };
        return;
      case 'display-name':
        if (channel) text = '';
        return;
      case 'programme': {
        wanted ??= opts.wanted(channels);
        const id = a.channel ?? '';
        const start = parseXmltvTime(a.start ?? '');
        const stop = a.stop ? parseXmltvTime(a.stop) : null;
        const outside = start === null || (stop !== null && (stop <= opts.from || start >= opts.to)) || (stop === null && start >= opts.to);
        draft =
          !wanted.has(id) || outside
            ? null
            : { channel: id, start, stop, title: '', titleIsGerman: false, subTitle: '', desc: '', category: '', episodeOnscreen: '', episodeNs: '', icon: '' };
        return;
      }
      case 'title':
      case 'sub-title':
      case 'desc':
      case 'category':
        if (draft) {
          text = '';
          textLang = a.lang ?? '';
        }
        return;
      case 'episode-num':
        if (draft) {
          text = '';
          episodeSystem = a.system ?? '';
        }
        return;
      case 'icon':
        if (draft && !draft.icon) draft.icon = a.src ?? '';
        return;
      default:
        return;
    }
  });
  const onText = (t: string): void => {
    if (text !== null) text += t;
  };
  parser.on('text', onText);
  parser.on('cdata', onText);
  parser.on('closetag', (tag) => {
    const value = text?.trim() ?? '';
    const capturing = text !== null;
    text = null;
    if (tag.name === 'tv') {
      rootClosed = true;
      return;
    }
    if (tag.name === 'channel' && channel) {
      if (channel.id) channels.push(channel);
      channel = null;
      return;
    }
    if (tag.name === 'display-name' && channel && capturing && value) {
      channel.names.push(value);
      return;
    }
    if (!draft) return;
    if (tag.name === 'programme') {
      const list = drafts.get(draft.channel) ?? [];
      list.push(draft);
      drafts.set(draft.channel, list);
      draft = null;
      return;
    }
    if (!capturing || !value) return;
    if (tag.name === 'title') {
      const german = textLang === 'de';
      if (!draft.title || (german && !draft.titleIsGerman)) {
        draft.title = value;
        draft.titleIsGerman = german;
      }
    } else if (tag.name === 'sub-title') draft.subTitle ||= value;
    else if (tag.name === 'desc') draft.desc ||= value;
    else if (tag.name === 'category') draft.category ||= value;
    else if (tag.name === 'episode-num') {
      if (episodeSystem === 'onscreen') draft.episodeOnscreen ||= value;
      else if (episodeSystem === 'xmltv_ns') draft.episodeNs ||= value;
    }
  });

  const decoder = new TextDecoder('utf-8');
  for await (const chunk of input) {
    parser.write(typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true }));
  }
  parser.write(decoder.decode());
  parser.close();

  if (root !== 'tv') throw new Error('Keine gültige XMLTV-Datei');
  if (!rootClosed) throw new Error('Die XMLTV-Datei ist unvollständig (Download abgebrochen?)');
  const programmes = new Map<string, Programme[]>();
  for (const [id, list] of drafts) programmes.set(id, finish(list, opts.from, opts.to));
  return { channels, programmes };
}
