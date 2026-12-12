export type DropPlace = 'before' | 'after';

/** Zielplatz, wenn der Sender mit Platz `from` vor/hinter den Sender mit Platz `target` gezogen wird. */
export function dropPosition(from: number, target: number, place: DropPlace): number {
  if (from === target) return from;
  if (from > target) return place === 'before' ? target : target + 1;
  return place === 'before' ? target - 1 : target;
}

/** Zielindex (nach Entfernen des gezogenen Eintrags) für eine Liste von IDs; -1 bei unbekannten IDs. */
export function dropIndex(ids: readonly string[], draggedId: string, targetId: string, place: DropPlace): number {
  if (!ids.includes(draggedId) || !ids.includes(targetId)) return -1;
  const rest = ids.filter((id) => id !== draggedId);
  const targetIndex = rest.indexOf(targetId);
  if (targetIndex < 0) return ids.indexOf(draggedId);
  return place === 'before' ? targetIndex : targetIndex + 1;
}
