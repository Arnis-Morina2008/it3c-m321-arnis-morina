import { expect, test } from 'vitest';
import { formatSentAt } from './formatSentAt';

const TODAY = new Date(2026, 11, 18, 22, 0);

/** Von heute: nur die Uhrzeit. Erzeugt in Ortszeit, damit der Test in jeder Zeitzone stimmt. */
test('zeigt bei einer Nachricht von heute nur die Uhrzeit', () => {
  const sentAt = new Date(2026, 11, 18, 14, 5).toISOString();

  expect(formatSentAt(sentAt, TODAY)).toBe('14:05');
});

/** Von früher: Ohne Datum sähe die Nachricht aus, als wäre sie von heute. */
test('zeigt bei einer älteren Nachricht auch das Datum', () => {
  const sentAt = new Date(2026, 10, 12, 20, 44).toISOString();

  expect(formatSentAt(sentAt, TODAY)).toBe('12.11.2026, 20:44');
});
