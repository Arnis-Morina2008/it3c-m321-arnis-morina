import { useCallback, useEffect, useState } from 'react';
import { startHistoryLoading } from '../api/historyLoader';
import { openRoomStream } from '../api/roomStream';
import { mergeMessages } from '../messages/mergeMessages';
import type { ChatMessage } from '../types';

/** connecting: noch nie verbunden. interrupted: war verbunden oder der Versuch ist gescheitert. */
export type ConnectionState = 'connecting' | 'connected' | 'interrupted';

/** Ob der Verlauf schon da ist. Ein leerer Raum und ein Fehler sehen sonst gleich aus. */
export type HistoryState = 'loading' | 'loaded' | 'failed';

/**
 * Alles, was ein offener Raum an Daten braucht: seine Nachrichten, den Zustand
 * der Verbindung und des Verlaufs.
 *
 * Die Reihenfolge ist wichtig: zuerst der Stream, dann der Verlauf. Umgekehrt
 * ginge verloren, was zwischen dem Laden und dem Öffnen geschickt wird. Darum
 * startet das Laden erst in handleOpen, und zwar nach JEDEM Öffnen.
 */
export function useRoomMessages(roomId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [historyState, setHistoryState] = useState<HistoryState>('loading');

  /** Der einzige Weg in die Liste. So kann keine Nachricht doppelt hineinkommen. */
  const addMessages = useCallback((incoming: ChatMessage[]) => {
    setMessages((current) => mergeMessages(current, incoming));
  }, []);

  useEffect(() => {
    let stopHistoryLoading: (() => void) | undefined;

    /** Verlauf ist da: einfügen und den Hinweis «wird geladen» wegnehmen. */
    function handleHistory(history: ChatMessage[]) {
      addMessages(history);
      setHistoryState('loaded');
    }

    /** Nach jedem Öffnen den Verlauf holen, ein noch laufendes Laden vorher beenden. */
    function handleOpen() {
      setConnectionState('connected');
      stopHistoryLoading?.();
      stopHistoryLoading = startHistoryLoading(roomId, {
        onLoaded: handleHistory,
        onFailed: () => setHistoryState('failed'),
      });
    }

    const closeStream = openRoomStream(roomId, {
      onOpen: handleOpen,
      onMessage: (message) => addMessages([message]),
      onDisconnect: () => setConnectionState('interrupted'),
    });

    // React ruft das beim Raumwechsel auf: danach darf nichts mehr ankommen.
    return () => {
      closeStream();
      stopHistoryLoading?.();
    };
  }, [roomId, addMessages]);

  return { messages, connectionState, historyState, addMessages };
}
