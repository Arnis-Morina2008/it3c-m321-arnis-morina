import { vi } from 'vitest';
import type { ChatMessage } from '../types';
import { FakeEventSource } from './FakeEventSource';

/**
 * Was der nachgebaute Server gerade antwortet. Ein Test verändert die Felder,
 * um zum Beispiel den chat-service «abstürzen» zu lassen.
 */
export interface FakeServer {
  history: ChatMessage[];
  sendStatus: number;
  sentContents: string[];
}

/** Ersetzt fetch und EventSource durch einen Server, der nur im Test existiert. */
export function startFakeServer(): FakeServer {
  const server: FakeServer = { history: [], sendStatus: 202, sentContents: [] };
  FakeEventSource.instances = [];

  /** GET liefert den Verlauf, POST nimmt eine Nachricht an oder lehnt sie ab. */
  async function answer(_url: string, options?: RequestInit): Promise<Response> {
    if (options?.method !== 'POST') {
      return new Response(JSON.stringify(server.history), { status: 200 });
    }
    if (server.sendStatus !== 202) {
      return new Response('Fehler', { status: server.sendStatus });
    }
    const request = JSON.parse(options.body as string);
    server.sentContents.push(request.content);
    const id = `server-id-${server.sentContents.length}`;
    const sentAt = `2026-12-18T11:00:0${server.sentContents.length}Z`;
    return new Response(JSON.stringify({ id, sentAt }), { status: 202 });
  }

  vi.stubGlobal('fetch', vi.fn(answer));
  vi.stubGlobal('EventSource', FakeEventSource);
  return server;
}
