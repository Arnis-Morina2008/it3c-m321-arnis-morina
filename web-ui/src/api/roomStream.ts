import type { ChatMessage } from '../types';

/** Pause, bevor die Seite nach einer Absage selbst einen neuen Stream öffnet. */
export const RECONNECT_DELAY_MS = 2000;

/** Was beim Stream passieren kann und wer es wissen will. */
export interface StreamHandlers {
  onOpen: () => void;
  onMessage: (message: ChatMessage) => void;
  onDisconnect: () => void;
}

/**
 * Hält den Live-Stream eines Raums offen, auch über Unterbrüche hinweg
 * (docs/spec-chat-oberflaeche.md 5, S5). Gibt eine Funktion zurück, die ihn schliesst.
 *
 * Reisst nur die Leitung ab, verbindet der Browser selbst neu und schickt
 * Last-Event-ID mit. Antwortet der gateway aber mit 502, weil der chat-service
 * gerade startet, gibt EventSource endgültig auf. Dann öffnet diese Funktion
 * nach einer Pause einen neuen Stream.
 */
export function openRoomStream(roomId: string, handlers: StreamHandlers): () => void {
  let eventSource: EventSource;
  let reconnectTimer: number | undefined;

  /** Öffnet einen neuen Stream und hängt die drei Ereignisse an. */
  function connect() {
    eventSource = new EventSource(`/stream?roomId=${roomId}`);
    eventSource.onopen = handlers.onOpen;
    eventSource.onmessage = handleMessage;
    eventSource.onerror = handleError;
  }

  /** Macht aus dem Text im data:-Feld wieder eine Nachricht. */
  function handleMessage(event: MessageEvent<string>) {
    const message: ChatMessage = JSON.parse(event.data);
    handlers.onMessage(message);
  }

  /** Meldet den Unterbruch. Nur bei CLOSED hat der Browser aufgegeben. */
  function handleError() {
    handlers.onDisconnect();
    if (eventSource.readyState === EventSource.CLOSED) {
      reconnectTimer = window.setTimeout(connect, RECONNECT_DELAY_MS);
    }
  }

  /** Beendet alles. Ohne clearTimeout käme nach dem Raumwechsel ein neuer Stream für den alten Raum. */
  function close() {
    window.clearTimeout(reconnectTimer);
    eventSource.close();
  }

  connect();
  return close;
}
