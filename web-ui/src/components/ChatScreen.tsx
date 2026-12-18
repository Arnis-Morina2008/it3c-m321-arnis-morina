import { useState } from 'react';
import { ROOMS } from '../rooms';
import type { ChatUser, Room } from '../types';
import { ChatRoom } from './ChatRoom';
import { RoomList } from './RoomList';

interface ChatScreenProps {
  user: ChatUser;
  onLogout: () => void;
}

/** Der Hauptbildschirm: links die Räume, rechts der offene Raum. */
export function ChatScreen({ user, onLogout }: ChatScreenProps) {
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);

  return (
    <div className="chat-screen">
      <aside className="sidebar">
        <RoomList rooms={ROOMS} selectedRoom={selectedRoom} onSelect={setSelectedRoom} />
        <div className="profile">
          <span className="profile-name">{user.name}</span>
          <button type="button" className="profile-button" onClick={onLogout}>
            Name ändern
          </button>
        </div>
      </aside>
      {/* key: Ändert er sich, baut React den Raum ab und einen neuen auf. So
          verschwinden Stream und Nachrichten des alten Raums von selbst (S4). */}
      {selectedRoom === null ? (
        <main className="no-room">Wähle einen Raum, um mitzureden.</main>
      ) : (
        <ChatRoom key={selectedRoom.id} room={selectedRoom} user={user} />
      )}
    </div>
  );
}
