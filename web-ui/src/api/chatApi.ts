import type { ChatMessage, ChatUser } from '../types';

/**
 * Warum das Senden gescheitert ist.
 *
 * unreachable: der Server ist weg, später nochmals versuchen hilft.
 * rejected: der Server will diese Nachricht nicht, nochmals versuchen hilft nicht.
 */
export type SendFailure = 'unreachable' | 'rejected';

/** Der Fehler von sendMessage. Er sagt dem Eingabefeld, welche Meldung passt. */
export class SendError extends Error {
  readonly failure: SendFailure;

  /** Merkt sich den Grund, damit die Oberfläche keinen Fehlertext auswerten muss. */
  constructor(failure: SendFailure) {
    super(`Message not sent: ${failure}`);
    this.failure = failure;
  }
}

/**
 * Lädt die letzten 50 Nachrichten eines Raums, älteste zuerst.
 *
 * Mit dem signal lässt sich der Aufruf abbrechen, wenn man den Raum wechselt,
 * bevor die Antwort da ist.
 */
export async function loadHistory(roomId: string, signal: AbortSignal): Promise<ChatMessage[]> {
  const response = await fetch(`/messages?roomId=${roomId}`, { signal });
  if (!response.ok) {
    throw new Error(`History not loaded: status ${response.status}`);
  }
  const history: ChatMessage[] = await response.json();
  return history;
}

/**
 * Schickt eine Nachricht und gibt sie so zurück, wie sie der Server angenommen hat.
 *
 * id und Zeit vergibt der Server. Mit dieser id erkennt mergeMessages die eigene
 * Nachricht wieder, wenn sie gleich darauf auch über den Stream kommt.
 */
export async function sendMessage(roomId: string, user: ChatUser, content: string): Promise<ChatMessage> {
  const request = { roomId, senderId: user.id, senderName: user.name, content };
  const response = await postMessage(request);

  if (response.status >= 500) {
    throw new SendError('unreachable');
  }
  if (!response.ok) {
    throw new SendError('rejected');
  }

  const accepted: { id: string; sentAt: string } = await response.json();
  return { ...request, id: accepted.id, sentAt: accepted.sentAt };
}

/**
 * Der eigentliche Aufruf. fetch wirft nur dann einen Fehler, wenn gar keine
 * Antwort kommt, zum Beispiel weil der gateway gestoppt ist. Für die Person am
 * Bildschirm ist das dasselbe wie eine 502.
 */
async function postMessage(request: object): Promise<Response> {
  try {
    return await fetch('/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
  } catch {
    throw new SendError('unreachable');
  }
}
