import type { Channel } from './types';

/** Sortiert stabil nach Senderplatz und vergibt lückenlos 1..n. */
export function renumber(channels: readonly Channel[]): Channel[] {
  return [...channels]
    .sort((a, b) => a.number - b.number)
    .map((c, i) => (c.number === i + 1 ? c : { ...c, number: i + 1 }));
}

/** Verschiebt einen Sender auf Platz `position` (1-basiert, geklemmt) und nummeriert neu. */
export function moveToPosition(channels: readonly Channel[], id: string, position: number): Channel[] {
  const sorted = renumber(channels);
  const from = sorted.findIndex((c) => c.id === id);
  if (from < 0) return sorted;
  const [moving] = sorted.splice(from, 1);
  if (!moving) return sorted;
  const to = Math.min(Math.max(Math.round(position), 1), sorted.length + 1) - 1;
  sorted.splice(to, 0, moving);
  return sorted.map((c, i) => (c.number === i + 1 ? c : { ...c, number: i + 1 }));
}
