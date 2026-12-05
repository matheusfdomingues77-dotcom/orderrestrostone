// Delivery zones list the postal codes they serve. A zone entry is either a
// full code ("01310-100", "560001") or a prefix ending in "*" ("013*" covers
// every Brazilian CEP starting with 013). Codes are compared without spaces,
// dashes or dots, so "01310-100" and "01310100" are the same CEP.

/** Strips formatting: keeps letters, digits and a trailing prefix "*". */
export function normalizePostalCode(code: string): string {
  const trimmed = code.trim().toUpperCase();
  const isPrefix = trimmed.endsWith('*');
  const core = trimmed.replace(/[^0-9A-Z]/g, '');
  return isPrefix ? `${core}*` : core;
}

/** Whether a zone entry (full code or "prefix*") covers the customer's code. */
export function postalCodeMatches(zoneEntry: string, customerCode: string): boolean {
  const entry = normalizePostalCode(zoneEntry);
  const code = normalizePostalCode(customerCode).replace(/\*$/, '');
  if (!entry || !code) return false;
  if (entry.endsWith('*')) {
    const prefix = entry.slice(0, -1);
    return prefix.length > 0 && code.startsWith(prefix);
  }
  return entry === code;
}

/**
 * Picks the zone that serves a code. Zones may nest (a building's CEP inside
 * a neighbourhood prefix): the most specific matching entry wins.
 */
export function findZoneForPostalCode<T extends { pincodes: string[] }>(
  zones: T[],
  customerCode: string,
): T | undefined {
  let best: { zone: T; specificity: number } | undefined;
  for (const zone of zones) {
    for (const entry of zone.pincodes) {
      if (!postalCodeMatches(entry, customerCode)) continue;
      const normalized = normalizePostalCode(entry);
      const specificity = normalized.endsWith('*')
        ? normalized.length - 1
        : Number.MAX_SAFE_INTEGER;
      if (!best || specificity > best.specificity) best = { zone, specificity };
    }
  }
  return best?.zone;
}
