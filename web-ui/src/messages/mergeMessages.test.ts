import { expect, test } from 'vitest';
import { createMessage } from '../test/testMessages';
import { mergeMessages } from './mergeMessages';

/** Der Kern von «keine doppelt»: Verlauf und Stream liefern dieselbe Nachricht. */
test('überspringt eine Nachricht, deren id schon da ist', () => {
  const first = createMessage('a', 1);
  const second = createMessage('b', 2);

  const merged = mergeMessages([first], [first, second]);

  expect(merged).toEqual([first, second]);
});

/** Auch innerhalb einer Lieferung darf nichts doppelt durchrutschen. */
test('überspringt eine doppelte id in derselben Lieferung', () => {
  const first = createMessage('a', 1);

  const merged = mergeMessages([], [first, first]);

  expect(merged).toEqual([first]);
});

/** Gleicher Text heisst nicht gleiche Nachricht: Zweimal «Ok» sind zwei Nachrichten. */
test('behält zwei Nachrichten mit gleichem Text', () => {
  const first = { ...createMessage('a', 1), content: 'Ok' };
  const second = { ...createMessage('b', 2), content: 'Ok' };

  const merged = mergeMessages([first], [second]);

  expect(merged).toEqual([first, second]);
});

/** Nachgeholte Nachrichten sind älter als die schon gezeigten und gehören dazwischen. */
test('sortiert nach Zeit, älteste zuerst', () => {
  const first = createMessage('a', 1);
  const second = createMessage('b', 2);
  const third = createMessage('c', 3);

  const merged = mergeMessages([first, third], [second]);

  expect(merged).toEqual([first, second, third]);
});

/** Als Text verglichen käme «10:00:01.5Z» vor «10:00:01Z», weil «.» vor «Z» steht. */
test('sortiert auch Zeiten mit verschieden vielen Nachkommastellen', () => {
  const early = { ...createMessage('a', 1), sentAt: '2026-12-18T10:00:01Z' };
  const late = { ...createMessage('b', 1), sentAt: '2026-12-18T10:00:01.500123456Z' };

  const merged = mergeMessages([], [late, early]);

  expect(merged).toEqual([early, late]);
});
