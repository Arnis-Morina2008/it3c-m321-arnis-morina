import type { ChatMessage } from '../types';

/** Der Raum, in dem die Tests spielen. */
export const TEST_ROOM_ID = '3f2b1c4e-0000-0000-0000-000000000001';

/**
 * Baut eine Nachricht von Ben. second bestimmt die Zeit: eine grössere Zahl ist
 * eine spätere Nachricht.
 */
export function createMessage(id: string, second: number): ChatMessage {
  const paddedSecond = String(second).padStart(2, '0');
  return {
    id,
    roomId: TEST_ROOM_ID,
    senderId: 'ben-id',
    senderName: 'Ben',
    content: `Text ${id}`,
    sentAt: `2026-12-18T10:00:${paddedSecond}Z`,
  };
}
