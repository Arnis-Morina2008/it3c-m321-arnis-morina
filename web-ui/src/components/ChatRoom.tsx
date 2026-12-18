import { sendMessage } from '../api/chatApi';
import { useRoomMessages, type ConnectionState } from '../hooks/useRoomMessages';
import type { ChatUser, Room } from '../types';
import { MessageInput } from './MessageInput';
import { MessageList } from './MessageList';

interface ChatRoomProps {
  room: Room;
  user: ChatUser;
}

/**
 * Ein offener Raum: Verbindungshinweis, Nachrichten und Eingabefeld.
 *
 * Die Komponente gehört zu genau einem Raum. Beim Wechsel wird sie nicht
 * umgebaut, sondern ersetzt (siehe key in ChatScreen).
 */
export function ChatRoom({ room, user }: ChatRoomProps) {
  const { messages, connectionState, historyState, addMessages } = useRoomMessages(room.id);

  /**
   * Schickt eine Nachricht und zeigt sie sofort an, ohne auf den Stream zu
   * warten. Kommt sie gleich darauf auch dort, sortiert addMessages sie aus.
   */
  async function handleSend(content: string) {
    const sentMessage = await sendMessage(room.id, user, content);
    addMessages([sentMessage]);
  }

  return (
    <main className="chat-room">
      <header className="room-header">
        <h1>{room.name}</h1>
      </header>
      <ConnectionNotice connectionState={connectionState} />
      <MessageList messages={messages} historyState={historyState} ownId={user.id} />
      <MessageInput roomName={room.name} onSend={handleSend} />
    </main>
  );
}

interface ConnectionNoticeProps {
  connectionState: ConnectionState;
}

/**
 * Sagt, wenn gerade nichts live ankommt (S5). Solange alles läuft, ist nichts zu
 * sehen. role="status" lässt auch Vorleseprogramme den Wechsel mitbekommen.
 */
function ConnectionNotice({ connectionState }: ConnectionNoticeProps) {
  let text = '';
  if (connectionState === 'connecting') {
    text = 'Verbindung wird aufgebaut …';
  }
  if (connectionState === 'interrupted') {
    text = 'Verbindung unterbrochen. Neuer Versuch läuft …';
  }

  return (
    <div className="connection-notice" role="status" data-state={connectionState}>
      {text}
    </div>
  );
}
