/**
 * Macht aus der Zeit vom Server eine lesbare Angabe in der Zeitzone des Browsers.
 *
 * Nachrichten von heute zeigen nur die Uhrzeit, ältere auch das Datum: «20:44»
 * allein wäre bei einer Nachricht von letzter Woche irreführend. now kommt als
 * Parameter herein, damit ein Test den heutigen Tag festlegen kann.
 */
export function formatSentAt(sentAt: string, now: Date): string {
  const sentDate = new Date(sentAt);
  const time = sentDate.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });

  const isToday = sentDate.toDateString() === now.toDateString();
  if (isToday) {
    return time;
  }

  const day = sentDate.toLocaleDateString('de-CH', { day: 'numeric', month: 'numeric', year: 'numeric' });
  return `${day}, ${time}`;
}
