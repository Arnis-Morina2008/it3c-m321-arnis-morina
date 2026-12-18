/**
 * Eine Nachricht, so wie sie der chat-service im Verlauf und im Stream schickt
 * (docs/spec-chat-oberflaeche.md 3).
 */
export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  content: string;
  sentAt: string;
}

/** Ein Raum, den man in der Liste links wählen kann. */
export interface Room {
  id: string;
  name: string;
}

/**
 * Die Person in diesem Browser-Tab. Die id ist zufällig und macht eigene
 * Nachrichten erkennbar, auch wenn zwei Personen gleich heissen.
 */
export interface ChatUser {
  id: string;
  name: string;
}
