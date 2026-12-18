import { formatSentAt } from '../messages/formatSentAt';
import type { ChatMessage } from '../types';

interface MessageItemProps {
  message: ChatMessage;
  isOwn: boolean;
}

/**
 * Eine einzelne Nachricht: eigene rechts und farbig, fremde links und hell.
 *
 * Name und Text stammen von anderen Personen. Sie stehen darum nur als {…} da:
 * React macht daraus einen Textknoten, und der Browser liest den nie als HTML.
 * Ein <img onerror=…> im Text ist damit nur Text (S6).
 */
export function MessageItem({ message, isOwn }: MessageItemProps) {
  const now = new Date();
  const time = formatSentAt(message.sentAt, now);
  const sender = isOwn ? 'Du' : message.senderName;

  return (
    <li className="message" data-own={isOwn}>
      <p className="message-meta">
        <span className="message-sender">{sender}</span> <time dateTime={message.sentAt}>{time}</time>
      </p>
      <p className="message-content">{message.content}</p>
    </li>
  );
}
