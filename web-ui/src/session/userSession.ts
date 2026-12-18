import type { ChatUser } from '../types';

/** Unter diesem Namen liegt die Person im sessionStorage. */
const STORAGE_KEY = 'chat-user';

/**
 * Macht aus einem Namen eine Person mit zufälliger id.
 *
 * Die id ist zufällig und nicht vom Namen abgeleitet: Zwei Personen dürfen
 * beide «Anna» heissen und sehen trotzdem nur ihre eigenen Nachrichten rechts.
 */
export function createUser(name: string): ChatUser {
  const id = crypto.randomUUID();
  return { id, name };
}

/**
 * Merkt sich die Person für diesen Browser-Tab. sessionStorage und nicht
 * localStorage, weil localStorage für alle Tabs gilt: Zwei Fenster wären dann
 * immer dieselbe Person.
 */
export function saveUser(user: ChatUser) {
  const json = JSON.stringify(user);
  sessionStorage.setItem(STORAGE_KEY, json);
}

/** Holt die Person nach einem Neuladen zurück. null heisst: noch nicht angemeldet. */
export function loadUser(): ChatUser | null {
  const json = sessionStorage.getItem(STORAGE_KEY);
  if (json === null) {
    return null;
  }
  const user: ChatUser = JSON.parse(json);
  return user;
}

/** Vergisst die Person, damit man einen anderen Namen wählen kann. */
export function clearUser() {
  sessionStorage.removeItem(STORAGE_KEY);
}
