import { useLayoutEffect, useRef } from 'react';
import type { HistoryState } from '../hooks/useRoomMessages';
import type { ChatMessage } from '../types';
import { MessageItem } from './MessageItem';

/** So nah am unteren Rand gilt man noch als «unten». */
const BOTTOM_TOLERANCE_PX = 40;

interface MessageListProps {
  messages: ChatMessage[];
  historyState: HistoryState;
  ownId: string;
}

/** Alle Nachrichten des Raums, älteste oben, mit einem Hinweis zum Verlauf. */
export function MessageList({ messages, historyState, ownId }: MessageListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);

  /** Merkt sich, ob die Person unten ist oder weiter oben liest. */
  function handleScroll() {
    const list = listRef.current!;
    const distanceToBottom = list.scrollHeight - list.scrollTop - list.clientHeight;
    isAtBottomRef.current = distanceToBottom < BOTTOM_TOLERANCE_PX;
  }

  /**
   * Springt bei neuen Nachrichten nach unten, aber nur, wenn man schon unten war
   * oder selbst geschrieben hat. Wer gerade alte Nachrichten liest, soll nicht
   * weggerissen werden.
   */
  useLayoutEffect(() => {
    const list = listRef.current!;
    const lastMessage = messages[messages.length - 1];
    const isLastMessageOwn = lastMessage?.senderId === ownId;
    if (isAtBottomRef.current || isLastMessageOwn) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, ownId]);

  const hint = describeHistory(historyState, messages.length);

  return (
    <div className="message-list" ref={listRef} onScroll={handleScroll} role="log" aria-label="Nachrichten" tabIndex={0}>
      {hint !== null && <p className="history-hint">{hint}</p>}
      <ol>
        {messages.map((message) => (
          <MessageItem key={message.id} message={message} isOwn={message.senderId === ownId} />
        ))}
      </ol>
    </div>
  );
}

/** Der Hinweis über den Nachrichten. null heisst: Es gibt nichts zu sagen. */
function describeHistory(historyState: HistoryState, messageCount: number): string | null {
  if (historyState === 'failed') {
    return 'Der Verlauf konnte nicht geladen werden. Neuer Versuch läuft …';
  }
  if (messageCount > 0) {
    return null;
  }
  if (historyState === 'loading') {
    return 'Verlauf wird geladen …';
  }
  return 'Noch keine Nachrichten. Schreib die erste!';
}
