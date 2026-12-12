/**
 * Reihenfolge der Versuche über mehrere Adressen eines Senders.
 *
 * Fällt eine Adresse aus, kommt sofort die nächste an die Reihe. Erst wenn in einer Runde jede
 * Adresse einmal versagt hat, wartet der Player die nächste Verzögerung ab und beginnt eine neue
 * Runde. Sind alle Verzögerungen verbraucht, gilt der Sender als offline. Mit nur einer Adresse
 * ergibt das genau Erstversuch + ein Neuversuch pro Verzögerung.
 */
export interface StreamCycle {
  /** Index der Adresse, die gerade versucht wird (in der Abspielreihenfolge) */
  index: number;
  /** Adresse, mit der die laufende Runde begann */
  roundStart: number;
  /** 0 = erste Runde, ab 1 Neuversuche */
  round: number;
}

export type FailureStep =
  | { kind: 'next'; cycle: StreamCycle }
  | { kind: 'wait'; delayMs: number; cycle: StreamCycle }
  | { kind: 'offline' };

/** Neue Runde, die bei `index` beginnt; auch nach erfolgreichem Start der laufenden Adresse. */
export function startCycle(index = 0): StreamCycle {
  return { index, roundStart: index, round: 0 };
}

/** Nächster Schritt, nachdem die aktuelle Adresse ausgefallen ist. */
export function nextAfterFailure(cycle: StreamCycle, count: number, delaysMs: readonly number[]): FailureStep {
  const index = (cycle.index + 1) % Math.max(count, 1);
  if (index !== cycle.roundStart) return { kind: 'next', cycle: { ...cycle, index } };
  const delayMs = delaysMs[cycle.round];
  if (delayMs === undefined) return { kind: 'offline' };
  return { kind: 'wait', delayMs, cycle: { index, roundStart: index, round: cycle.round + 1 } };
}
