import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { createMessage } from '../test/testMessages';
import { MessageItem } from './MessageItem';

const ATTACK = '<img src=x onerror=alert(1)>';

/**
 * Pflichttest zu S6: Fremder Text erscheint wörtlich, und der Browser macht kein
 * Bild daraus. Ohne Bild gibt es auch kein onerror, das ein Skript starten könnte.
 */
test('zeigt HTML in einer Nachricht als Text und nicht als Element', () => {
  const message = { ...createMessage('a', 1), content: ATTACK };

  const { container } = render(<MessageItem message={message} isOwn={false} />);

  expect(screen.getByText(ATTACK)).toBeTruthy();
  expect(container.querySelector('img')).toBeNull();
});

/** Auch der Name ist frei eingetippt, also genauso fremder Text. */
test('zeigt HTML im Namen als Text und nicht als Element', () => {
  const message = { ...createMessage('a', 1), senderName: ATTACK };

  const { container } = render(<MessageItem message={message} isOwn={false} />);

  expect(screen.getByText(ATTACK)).toBeTruthy();
  expect(container.querySelector('img')).toBeNull();
});

/** Eigene und fremde Nachrichten müssen im HTML unterscheidbar sein, das CSS baut darauf auf. */
test('kennzeichnet eigene Nachrichten', () => {
  const message = createMessage('a', 1);

  const { container } = render(<MessageItem message={message} isOwn={true} />);

  expect(container.querySelector('[data-own="true"]')).not.toBeNull();
  expect(screen.getByText('Du')).toBeTruthy();
});
