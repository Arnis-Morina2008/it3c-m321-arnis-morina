import { useState, type FormEvent } from 'react';

/**
 * Längster erlaubter Name. In der Datenbank haben 255 Zeichen Platz; ein
 * längerer Name würde die Nachricht beim Speichern scheitern lassen.
 */
const MAX_NAME_LENGTH = 50;

interface LoginScreenProps {
  onLogin: (name: string) => void;
}

/**
 * Der erste Bildschirm: Man tippt ein, wie man heisst. Das ist kein Login, denn
 * niemand prüft den Namen. Keycloak ersetzt diesen Bildschirm später.
 */
export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [name, setName] = useState('');
  const trimmedName = name.trim();

  /** Ein form statt nur eines Knopfs, damit auch Enter funktioniert. */
  function handleSubmit(event: FormEvent) {
    // Sonst würde der Browser die Seite neu laden.
    event.preventDefault();
    if (trimmedName !== '') {
      onLogin(trimmedName);
    }
  }

  return (
    <main className="login">
      <h1 className="login-title">Chat</h1>
      <form className="login-form" onSubmit={handleSubmit}>
        <label htmlFor="name">Dein Name</label>
        <input
          id="name"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
        <p className="login-hint">So sehen dich die anderen im Raum.</p>
        <button type="submit" className="primary-button" disabled={trimmedName === ''}>
          Weiter
        </button>
      </form>
    </main>
  );
}
