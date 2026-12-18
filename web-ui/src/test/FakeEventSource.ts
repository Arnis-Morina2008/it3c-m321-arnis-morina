import { act } from '@testing-library/react';
import type { ChatMessage } from '../types';

/**
 * Ein nachgebauter EventSource für die Tests. jsdom kennt keinen, und nur mit
 * einem Nachbau lässt sich ein Abbruch genau im gewünschten Moment auslösen.
 */
export class FakeEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;

  /** Alle bisher geöffneten Streams, der neuste zuletzt. Vor jedem Test leeren. */
  static instances: FakeEventSource[] = [];

  readonly url: string;
  readyState = FakeEventSource.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;

  /** Merkt sich die Adresse und trägt sich in die Liste ein. */
  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  /** Der zuletzt geöffnete Stream. */
  static latest(): FakeEventSource {
    return FakeEventSource.instances[FakeEventSource.instances.length - 1];
  }

  /** Der Server nimmt die Verbindung an. */
  open() {
    this.readyState = FakeEventSource.OPEN;
    act(() => this.onopen?.());
  }

  /** Der Server schickt eine Nachricht. */
  receive(message: ChatMessage) {
    const data = JSON.stringify(message);
    act(() => this.onmessage?.({ data }));
  }

  /** Die Leitung reisst ab. Der Browser versucht es selbst weiter. */
  loseConnection() {
    this.readyState = FakeEventSource.CONNECTING;
    act(() => this.onerror?.());
  }

  /** Der gateway antwortet mit 502. Der Browser gibt endgültig auf. */
  failForGood() {
    this.readyState = FakeEventSource.CLOSED;
    act(() => this.onerror?.());
  }

  /** Die Seite schliesst den Stream. */
  close() {
    this.readyState = FakeEventSource.CLOSED;
  }
}
