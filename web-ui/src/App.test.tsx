import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from './App';

/** Beweist, dass Build, React und Testumgebung zusammenspielen. */
test('zeigt die Überschrift', () => {
  render(<App />);

  const heading = screen.getByRole('heading', { name: 'Chat' });

  expect(heading).toBeTruthy();
});
