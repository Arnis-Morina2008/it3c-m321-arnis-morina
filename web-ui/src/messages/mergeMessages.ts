import type { ChatMessage } from '../types';

/**
 * Fügt neue Nachrichten in die Liste ein, jede genau einmal.
 *
 * Dieselbe Nachricht kann auf drei Wegen ankommen: als Antwort auf das Senden,
 * über den Live-Stream und im Verlauf nach einer Neuverbindung. Alle drei Wege
 * laufen durch diese Funktion. Erkannt wird eine Nachricht nur an ihrer id,
 * denn Text und Absender dürfen sich wiederholen.
 */
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const knownIds = new Set<string>();
  for (const message of current) {
    knownIds.add(message.id);
  }

  const merged = [...current];
  for (const message of incoming) {
    if (!knownIds.has(message.id)) {
      knownIds.add(message.id);
      merged.push(message);
    }
  }

  // Nichts Neues: dieselbe Liste zurückgeben, dann zeichnet React nicht neu.
  if (merged.length === current.length) {
    return current;
  }

  merged.sort(compareBySentAt);
  return merged;
}

/**
 * Vergleicht zwei Nachrichten nach ihrer Zeit, die ältere zuerst.
 *
 * Verglichen werden Zahlen und nicht die Texte: Der Server lässt Nullen am Ende
 * weg, darum sind die Zeitangaben verschieden lang und als Text nicht sortierbar.
 */
function compareBySentAt(first: ChatMessage, second: ChatMessage): number {
  const firstTime = Date.parse(first.sentAt);
  const secondTime = Date.parse(second.sentAt);
  return firstTime - secondTime;
}
