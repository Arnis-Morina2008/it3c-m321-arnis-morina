import { expect, test, vi } from 'vitest';
import { TEST_ROOM_ID } from '../test/testMessages';
import { sendMessage } from './chatApi';

const ANNA = { id: 'anna-id', name: 'Anna' };

/** Ersetzt fetch durch eine feste Antwort. */
function answerWith(status: number, body: string) {
  const fetchMock = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal('fetch', fetchMock);
}

/** Die id aus der Antwort muss übernommen werden, sonst erscheint die eigene Nachricht doppelt. */
test('gibt die Nachricht mit id und Zeit vom Server zurück', async () => {
  answerWith(202, '{"id":"server-id","sentAt":"2026-12-18T10:00:00Z"}');

  const message = await sendMessage(TEST_ROOM_ID, ANNA, 'Hallo');

  expect(message).toEqual({
    id: 'server-id',
    roomId: TEST_ROOM_ID,
    senderId: 'anna-id',
    senderName: 'Anna',
    content: 'Hallo',
    sentAt: '2026-12-18T10:00:00Z',
  });
});

/** 502 kommt vom gateway, 503 vom chat-service ohne RabbitMQ: beides heisst später nochmals. */
test.each([502, 503, 504])('meldet bei %i einen nicht erreichbaren Server', async (status) => {
  answerWith(status, 'Fehler');

  const sending = sendMessage(TEST_ROOM_ID, ANNA, 'Hallo');

  await expect(sending).rejects.toMatchObject({ failure: 'unreachable' });
});

/** Auch ohne jede Antwort darf kein roher fetch-Fehler bei der Oberfläche ankommen. */
test('meldet einen nicht erreichbaren Server, wenn keine Antwort kommt', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

  const sending = sendMessage(TEST_ROOM_ID, ANNA, 'Hallo');

  await expect(sending).rejects.toMatchObject({ failure: 'unreachable' });
});

/** Bei 400 und 413 hilft ein zweiter Versuch mit demselben Text nicht. */
test.each([400, 413])('meldet bei %i eine abgelehnte Nachricht', async (status) => {
  answerWith(status, 'Fehler');

  const sending = sendMessage(TEST_ROOM_ID, ANNA, 'Hallo');

  await expect(sending).rejects.toMatchObject({ failure: 'rejected' });
});
