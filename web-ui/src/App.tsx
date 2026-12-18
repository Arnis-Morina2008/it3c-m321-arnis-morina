import { useState } from 'react';
import { ChatScreen } from './components/ChatScreen';
import { LoginScreen } from './components/LoginScreen';
import { clearUser, createUser, loadUser, saveUser } from './session/userSession';
import type { ChatUser } from './types';

/**
 * Die oberste Komponente. Sie entscheidet nur, welcher der zwei Bildschirme zu
 * sehen ist: ohne Namen die Anmeldung, sonst der Chat.
 */
export function App() {
  const [user, setUser] = useState<ChatUser | null>(loadUser);

  /** Aus dem eingetippten Namen wird eine Person, die ein Neuladen überlebt. */
  function handleLogin(name: string) {
    const newUser = createUser(name);
    saveUser(newUser);
    setUser(newUser);
  }

  /** Zurück zur Anmeldung. */
  function handleLogout() {
    clearUser();
    setUser(null);
  }

  if (user === null) {
    return <LoginScreen onLogin={handleLogin} />;
  }
  return <ChatScreen user={user} onLogout={handleLogout} />;
}
