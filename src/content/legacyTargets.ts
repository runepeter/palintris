import { parseLevelId } from '../core/progression';

/**
 * Målene i tidligere kampanjer, én streng per verden og ett siffer per nivå. Alle var ekte minimum.
 * Lagrede førsteforsøk peker på brettet de ble spilt på, så «sterke forsøk» må måles mot det gamle målet.
 */
const LEGACY_TARGETS: Readonly<Record<number, readonly string[]>> = {
  1: [
    '112132322223333',
    '222222233333333',
    '222222233333333',
    '222222233333333',
    '333333344444444',
    '344433444444444',
  ],
};

export const legacyTarget = (contentVersion: number, id: string): number | undefined => {
  const parsed = parseLevelId(id);
  const digit = parsed === null ? undefined : LEGACY_TARGETS[contentVersion]?.[parsed.world - 1]?.[parsed.n - 1];
  return digit === undefined ? undefined : Number(digit);
};
