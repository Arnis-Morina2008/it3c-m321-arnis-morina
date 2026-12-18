import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { SendError } from '../api/chatApi';

const UNREACHABLE_TEXT =
  'Nachricht nicht gesendet: Der Server ist gerade nicht erreichbar. Dein Text ist noch da, versuch es gleich nochmals.';

const REJECTED_TEXT =
  'Nachricht nicht gesendet: Der Server hat sie abgelehnt. Kürze oder ändere den Text.';

interface MessageInputProps {
  roomName: string;
  onSend: (content: string) => Promise<void>;
}

/**
 * Das Eingabefeld mit dem Knopf «Senden».
 *
 * Die wichtigste Regel steht in submit(): Geleert wird das Feld erst, wenn der
 * Server die Nachricht angenommen hat. Kein Fehler darf den Text löschen (S7).
 */
export function MessageInput({ roomName, onSend }: MessageInputProps) {
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const content = text.trim();
  const canSend = content !== '' && !isSending;

  /**
   * Schickt den Text ab. Solange die Antwort fehlt, ist alles gesperrt, sonst
   * würde ein zweites Enter dieselbe Nachricht doppelt schicken.
   */
  async function submit() {
    if (!canSend) {
      return;
    }
    setIsSending(true);
    setErrorText(null);
    try {
      await onSend(content);
      setText('');
    } catch (error) {
      const description = describeError(error);
      setErrorText(description);
    }
    setIsSending(false);
    textareaRef.current?.focus();
  }

  /** Klick auf «Senden». Ohne preventDefault lädt der Browser die Seite neu. */
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  /**
   * Enter sendet, Umschalt+Enter macht eine neue Zeile. isComposing: Bei
   * Tastaturen, die Zeichen zusammensetzen, bestätigt Enter nur das Zeichen.
   */
  function handleKeyDown(event: KeyboardEvent) {
    const isPlainEnter = event.key === 'Enter' && !event.shiftKey;
    if (isPlainEnter && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form className="message-input" onSubmit={handleSubmit}>
      {errorText === null ? (
        <p className="input-hint">Enter sendet, Umschalt+Enter macht eine neue Zeile.</p>
      ) : (
        <p className="input-error" role="alert">
          {errorText}
        </p>
      )}
      {/* readOnly statt disabled: Ein gesperrtes Feld verliert den Cursor. */}
      <textarea
        ref={textareaRef}
        value={text}
        rows={1}
        readOnly={isSending}
        autoFocus
        aria-label={`Nachricht an ${roomName}`}
        placeholder={`Nachricht an ${roomName}`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <button type="submit" className="primary-button" disabled={!canSend}>
        Senden
      </button>
    </form>
  );
}

/** Übersetzt den Fehler in eine Meldung, die sagt, was man jetzt tun kann. */
function describeError(error: unknown): string {
  if (error instanceof SendError && error.failure === 'rejected') {
    return REJECTED_TEXT;
  }
  return UNREACHABLE_TEXT;
}
