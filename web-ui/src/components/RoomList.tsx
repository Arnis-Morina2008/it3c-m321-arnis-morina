import type { Room } from '../types';

interface RoomListProps {
  rooms: Room[];
  selectedRoom: Room | null;
  onSelect: (room: Room) => void;
}

/** Die Liste der Räume. Der offene Raum ist hervorgehoben. */
export function RoomList({ rooms, selectedRoom, onSelect }: RoomListProps) {
  return (
    <nav className="room-list" aria-label="Räume">
      <h2 className="room-list-title">Räume</h2>
      <ul>
        {rooms.map((room) => (
          <li key={room.id}>
            <button
              type="button"
              className="room-button"
              aria-current={room.id === selectedRoom?.id}
              onClick={() => onSelect(room)}
            >
              {room.name}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
