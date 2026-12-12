import type { Channel, M3uEntry } from '../../shared/types';

export function entry(name: string, extra: Partial<M3uEntry> = {}): M3uEntry {
  return {
    name,
    url: `https://${name.toLowerCase().replace(/\W+/g, '')}.example/live.m3u8`,
    tvgId: `${name.replace(/\W+/g, '')}.de`,
    tvgName: '',
    tvgLogo: '',
    groupTitle: 'General',
    headers: {},
    fallbacks: [],
    ...extra,
  };
}

export function channel(id: string, number: number, extra: Partial<Channel> = {}): Channel {
  return {
    id,
    sourceId: 's1',
    name: id.toUpperCase(),
    tvgId: '',
    tvgName: '',
    logo: '',
    group: '',
    url: `https://${id}.example/live.m3u8`,
    headers: {},
    fallbacks: [],
    preferredUrl: null,
    number,
    hidden: false,
    hiddenReason: null,
    status: 'unknown',
    epgOverride: null,
    ...extra,
  };
}
