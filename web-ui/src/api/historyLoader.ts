import type { ChatMessage } from '../types';
import { loadHistory } from './chatApi';

/** Abstand bis zum nächsten Laden, nach einem Erfolg und nach einem Fehler. */
export const RELOAD_DELAY_MS = 3000;

/**
 * So oft wird der Verlauf nach jedem Öffnen des Streams erfolgreich geladen.
 *
 * Zweimal, weil der batch-writer etwas später schreibt, als der Stream liefert:
 * Eine Nachricht von kurz vor der Verbindung kann beim ersten Laden noch fehlen
 * und im Stream schon vorbei sein.
 */
const LOADS_PER_CONNECTION = 2;

/** Wer wissen will, ob der Verlauf da ist. */
export interface HistoryHandlers {
  onLoaded: (history: ChatMessage[]) => void;
  onFailed: () => void;
}

/**
 * Lädt den Verlauf zweimal im Abstand von 3 s und versucht es nach einem Fehler
 * weiter. Gibt eine Funktion zurück, die das Laden abbricht.
 */
export function startHistoryLoading(roomId: string, handlers: HistoryHandlers): () => void {
  const abortController = new AbortController();
  let reloadTimer: number | undefined;
  let completedLoads = 0;

  /** Ein Durchgang: laden, Ergebnis melden, den nächsten Durchgang planen. */
  async function load() {
    const history = await tryLoadHistory(roomId, abortController.signal);
    // Während des Wartens kann der Raum gewechselt worden sein.
    if (abortController.signal.aborted) {
      return;
    }

    if (history === null) {
      handlers.onFailed();
    } else {
      completedLoads = completedLoads + 1;
      handlers.onLoaded(history);
    }

    if (completedLoads < LOADS_PER_CONNECTION) {
      reloadTimer = window.setTimeout(load, RELOAD_DELAY_MS);
    }
  }

  /** Bricht den laufenden Aufruf ab und streicht den geplanten. */
  function stop() {
    abortController.abort();
    window.clearTimeout(reloadTimer);
  }

  load();
  return stop;
}

/** Wie loadHistory, aber mit null statt einem Fehler, damit load() kurz bleibt. */
async function tryLoadHistory(roomId: string, signal: AbortSignal): Promise<ChatMessage[] | null> {
  try {
    return await loadHistory(roomId, signal);
  } catch {
    return null;
  }
}
