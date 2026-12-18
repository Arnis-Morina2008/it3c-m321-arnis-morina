import type { Room } from './types';

/**
 * Die Räume der App, bewusst als feste Liste (docs/spec-chat-oberflaeche.md 3.2).
 *
 * Räume anlegen gehört nicht zu diesem Auftrag, die Liste ändert sich also nie.
 * Die ID von «General» ist dieselbe wie in postgres/init.sql.
 */
export const ROOMS: Room[] = [
  { id: '3f2b1c4e-0000-0000-0000-000000000001', name: 'General' },
  { id: '3f2b1c4e-0000-0000-0000-000000000002', name: 'Projekt' },
  { id: '3f2b1c4e-0000-0000-0000-000000000003', name: 'Pause' },
];
