import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { RELOAD_DELAY_MS } from '../api/historyLoader';
import { RECONNECT_DELAY_MS } from '../api/roomStream';
import { FakeEventSource } from '../test/FakeEventSource';
import { createMessage, TEST_ROOM_ID } from '../test/testMessages';
import type { ChatMessage } from '../types';
import { useRoomMessages } from './useRoomMessages';

/** Was der nachgebaute Server als Verlauf liefert. null heisst: Datenbank weg, 503. */
let serverHistory: ChatMessage[] | null;

/** Wie oft der Verlauf geladen wurde. */
let historyRequests: number;

/** Antwortet auf GET /messages mit dem aktuellen Stand von serverHistory. */
async function answerHistory(): Promise<Response> {
  historyRequests = historyRequests + 1;
  if (serverHistory === null) {
    return new Response('Datenbank weg', { status: 503 });
  }
  return new Response(JSON.stringify(serverHistory), { status: 200 });
}

/** Lässt die nachgebaute Uhr laufen und wartet auf alle Antworten. */
async function advanceTime(milliseconds: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

beforeEach(() => {
  FakeEventSource.instances = [];
  serverHistory = [];
  historyRequests = 0;
  vi.useFakeTimers();
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubGlobal('fetch', vi.fn(answerHistory));
});

afterEach(() => {
  vi.useRealTimers();
});

/** Zuerst der Stream, dann der Verlauf: Vor dem Öffnen darf nichts geladen werden (S5). */
test('lädt den Verlauf erst, wenn der Stream offen ist', async () => {
  serverHistory = [createMessage('a', 1)];
  const { result } = renderHook(() => useRoomMessages(TEST_ROOM_ID));
  await advanceTime(0);
  expect(historyRequests).toBe(0);

  FakeEventSource.latest().open();
  await advanceTime(0);

  expect(result.current.messages).toEqual(serverHistory);
  expect(result.current.historyState).toBe('loaded');
});

/**
 * Der ganze Ablauf von S5: Nachricht a ist da, der chat-service startet neu, b
 * wird in der Zwischenzeit gesendet. Danach liefert der Verlauf a und b, und der
 * Stream b ein zweites Mal. Jede darf nur einmal dastehen.
 */
test('zeigt nach einer Neuverbindung alle Nachrichten genau einmal', async () => {
  const messageA = createMessage('a', 1);
  const messageB = createMessage('b', 2);
  const { result } = renderHook(() => useRoomMessages(TEST_ROOM_ID));
  FakeEventSource.latest().open();
  await advanceTime(0);
  FakeEventSource.latest().receive(messageA);

  FakeEventSource.latest().failForGood();
  expect(result.current.connectionState).toBe('interrupted');
  await advanceTime(RECONNECT_DELAY_MS);
  expect(FakeEventSource.instances).toHaveLength(2);

  serverHistory = [messageA, messageB];
  FakeEventSource.latest().open();
  await advanceTime(0);
  FakeEventSource.latest().receive(messageB);

  expect(result.current.messages).toEqual([messageA, messageB]);
  expect(result.current.connectionState).toBe('connected');
});

/** Reisst nur die Leitung, verbindet der Browser selbst. Ein zweiter Stream wäre einer zu viel. */
test('öffnet keinen eigenen Stream, solange der Browser selbst neu verbindet', async () => {
  const { result } = renderHook(() => useRoomMessages(TEST_ROOM_ID));
  FakeEventSource.latest().open();

  FakeEventSource.latest().loseConnection();
  await advanceTime(RECONNECT_DELAY_MS * 5);

  expect(result.current.connectionState).toBe('interrupted');
  expect(FakeEventSource.instances).toHaveLength(1);
});

/** Der batch-writer war beim ersten Laden noch nicht fertig, der Stream hatte b schon verpasst. */
test('holt eine Nachricht nach, die beim ersten Laden noch nicht gespeichert war', async () => {
  const messageB = createMessage('b', 2);
  const { result } = renderHook(() => useRoomMessages(TEST_ROOM_ID));
  FakeEventSource.latest().open();
  await advanceTime(0);
  expect(result.current.messages).toEqual([]);

  serverHistory = [messageB];
  await advanceTime(RELOAD_DELAY_MS);

  expect(result.current.messages).toEqual([messageB]);
});

/** Nach zweimal Laden ist Schluss, sonst würde die Seite den Server dauernd abfragen. */
test('lädt den Verlauf pro Verbindung genau zweimal', async () => {
  renderHook(() => useRoomMessages(TEST_ROOM_ID));
  FakeEventSource.latest().open();

  await advanceTime(RELOAD_DELAY_MS * 10);

  expect(historyRequests).toBe(2);
});

/** Startet Postgres erst später, soll der Verlauf ohne Neuladen der Seite erscheinen. */
test('versucht es weiter, wenn der Verlauf nicht geladen werden kann', async () => {
  serverHistory = null;
  const { result } = renderHook(() => useRoomMessages(TEST_ROOM_ID));
  FakeEventSource.latest().open();
  await advanceTime(RELOAD_DELAY_MS * 3);
  expect(result.current.historyState).toBe('failed');

  serverHistory = [createMessage('a', 1)];
  await advanceTime(RELOAD_DELAY_MS);

  expect(result.current.historyState).toBe('loaded');
  expect(result.current.messages).toEqual(serverHistory);
});

/** Raum verlassen: Stream zu, kein Laden mehr, kein neuer Stream für den alten Raum (S4). */
test('beendet beim Verlassen des Raums Stream, Laden und Neuverbindung', async () => {
  const { unmount } = renderHook(() => useRoomMessages(TEST_ROOM_ID));
  FakeEventSource.latest().open();
  await advanceTime(0);
  FakeEventSource.latest().failForGood();

  unmount();
  await advanceTime(RELOAD_DELAY_MS * 10);

  expect(FakeEventSource.instances).toHaveLength(1);
  expect(FakeEventSource.latest().readyState).toBe(FakeEventSource.CLOSED);
  expect(historyRequests).toBe(1);
});
