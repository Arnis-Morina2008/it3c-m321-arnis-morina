import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { RECONNECT_DELAY_MS } from '../api/roomStream';
import { FakeEventSource } from '../test/FakeEventSource';
import { startFakeServer, type FakeServer } from '../test/fakeServer';
import { createMessage, TEST_ROOM_ID } from '../test/testMessages';
import { ChatRoom } from './ChatRoom';

const ROOM = { id: TEST_ROOM_ID, name: 'General' };
const ANNA = { id: 'anna-id', name: 'Anna' };

let server: FakeServer;

beforeEach(() => {
  server = startFakeServer();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Öffnet den Raum als Anna und lässt den Stream verbinden. */
function openRoom() {
  render(<ChatRoom room={ROOM} user={ANNA} />);
  FakeEventSource.latest().open();
}

/** Das Eingabefeld, so wie es ein Mensch findet: über seine Beschriftung. */
function findInput(): HTMLTextAreaElement {
  return screen.getByRole('textbox', { name: 'Nachricht an General' });
}

/**
 * Pflichttest zu S5: Nach einer Neuverbindung liefern Verlauf und Stream dieselbe
 * Nachricht. Auf dem Bildschirm steht sie trotzdem nur einmal, und die in der
 * Zwischenzeit verpasste ist auch da.
 */
test('zeigt nach einer Neuverbindung keine Nachricht doppelt', async () => {
  vi.useFakeTimers();
  const knownMessage = createMessage('bekannt', 1);
  const missedMessage = createMessage('verpasst', 2);
  openRoom();
  FakeEventSource.latest().receive(knownMessage);

  FakeEventSource.latest().failForGood();
  expect(screen.getByRole('status').textContent).toContain('Verbindung unterbrochen');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY_MS);
  });
  server.history = [knownMessage, missedMessage];
  FakeEventSource.latest().open();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  FakeEventSource.latest().receive(missedMessage);

  expect(screen.getAllByText('Text bekannt')).toHaveLength(1);
  expect(screen.getAllByText('Text verpasst')).toHaveLength(1);
  expect(screen.getByRole('status').textContent).toBe('');
});

/** Die eigene Nachricht kommt zweimal an: als Antwort auf das Senden und im Stream (S3). */
test('zeigt die eigene Nachricht genau einmal', async () => {
  openRoom();

  await userEvent.type(findInput(), 'Hoi{Enter}');
  await screen.findByText('Hoi');
  const echo = { ...createMessage('server-id-1', 1), senderId: ANNA.id, content: 'Hoi' };
  FakeEventSource.latest().receive(echo);

  expect(screen.getAllByText('Hoi')).toHaveLength(1);
  expect(findInput().value).toBe('');
});

/** S7: Der Text gehört der Person, bis der Server ihn angenommen hat. */
test('behält den Text, wenn das Senden fehlschlägt, und sendet ihn beim nächsten Versuch', async () => {
  server.sendStatus = 502;
  openRoom();

  await userEvent.type(findInput(), 'Wichtig{Enter}');
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('nicht erreichbar');
  expect(findInput().value).toBe('Wichtig');

  server.sendStatus = 202;
  await userEvent.click(screen.getByRole('button', { name: 'Senden' }));
  await waitFor(() => expect(findInput().value).toBe(''));
  expect(server.sentContents).toEqual(['Wichtig']);
  expect(screen.queryByRole('alert')).toBeNull();
});

/** S6: Nur Leerzeichen und Zeilenumbrüche sind keine Nachricht. */
test('sendet keine leere Nachricht', async () => {
  openRoom();
  const sendButton: HTMLButtonElement = screen.getByRole('button', { name: 'Senden' });

  await userEvent.type(findInput(), '   {Shift>}{Enter}{/Shift}  {Enter}');

  expect(sendButton.disabled).toBe(true);
  expect(server.sentContents).toEqual([]);
});

/** Umschalt+Enter darf nicht senden, sonst gäbe es keine mehrzeiligen Nachrichten. */
test('macht mit Umschalt+Enter eine neue Zeile', async () => {
  openRoom();

  await userEvent.type(findInput(), 'eins{Shift>}{Enter}{/Shift}zwei');
  expect(server.sentContents).toEqual([]);
  await userEvent.keyboard('{Enter}');

  await waitFor(() => expect(server.sentContents).toEqual(['eins\nzwei']));
});
