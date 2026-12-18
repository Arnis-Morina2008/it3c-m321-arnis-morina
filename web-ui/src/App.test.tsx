import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test } from 'vitest';
import { App } from './App';
import { ROOMS } from './rooms';
import { FakeEventSource } from './test/FakeEventSource';
import { startFakeServer } from './test/fakeServer';
import { createMessage } from './test/testMessages';

beforeEach(() => {
  sessionStorage.clear();
  startFakeServer();
});

/** Meldet sich an, so wie es eine Person tun würde. */
async function login(name: string) {
  await userEvent.type(screen.getByLabelText('Dein Name'), name);
  await userEvent.click(screen.getByRole('button', { name: 'Weiter' }));
}

/** Ein leerer Absender würde vom Server abgelehnt, darum kommt man ohne Namen nicht weiter. */
test('lässt niemanden ohne Namen hinein', async () => {
  render(<App />);
  const button: HTMLButtonElement = screen.getByRole('button', { name: 'Weiter' });

  await userEvent.type(screen.getByLabelText('Dein Name'), '   ');

  expect(button.disabled).toBe(true);
});

/** Neu laden heisst: Die Komponente verschwindet und wird frisch gebaut. */
test('behält den Namen nach einem Neuladen', async () => {
  const { unmount } = render(<App />);
  await login('Anna');
  unmount();

  render(<App />);

  expect(screen.getByText('Anna')).toBeTruthy();
});

/**
 * S4: Nach dem Wechsel ist nichts aus dem alten Raum zu sehen, sein Stream ist zu,
 * und es läuft genau ein neuer für den neuen Raum.
 */
test('trennt die Räume beim Wechsel', async () => {
  const [general, project] = ROOMS;
  render(<App />);
  await login('Anna');
  await userEvent.click(screen.getByRole('button', { name: general.name }));
  const generalStream = FakeEventSource.latest();
  generalStream.open();
  generalStream.receive(createMessage('aus General', 1));
  expect(screen.getByText('Text aus General')).toBeTruthy();

  await userEvent.click(screen.getByRole('button', { name: project.name }));
  // Trifft noch etwas für den alten Raum ein, darf es nirgends erscheinen.
  const lateMessage = JSON.stringify(createMessage('zu spät', 2));
  act(() => generalStream.onmessage?.({ data: lateMessage }));

  expect(screen.queryByText('Text aus General')).toBeNull();
  expect(screen.queryByText('Text zu spät')).toBeNull();
  expect(generalStream.readyState).toBe(FakeEventSource.CLOSED);
  expect(FakeEventSource.latest().url).toBe(`/stream?roomId=${project.id}`);
});
