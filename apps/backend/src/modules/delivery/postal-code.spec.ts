import {
  findZoneForPostalCode,
  normalizePostalCode,
  postalCodeMatches,
} from './postal-code';

describe('postal codes (CEP / pincode)', () => {
  it('normalizes formatting', () => {
    expect(normalizePostalCode(' 01310-100 ')).toBe('01310100');
    expect(normalizePostalCode('013*')).toBe('013*');
    expect(normalizePostalCode('560 001')).toBe('560001');
  });

  it('matches full codes regardless of the dash', () => {
    expect(postalCodeMatches('01310-100', '01310100')).toBe(true);
    expect(postalCodeMatches('01310100', '01310-101')).toBe(false);
    expect(postalCodeMatches('560001', '560001')).toBe(true);
  });

  it('matches prefix entries', () => {
    expect(postalCodeMatches('013*', '01310-100')).toBe(true);
    expect(postalCodeMatches('013*', '01410-100')).toBe(false);
    expect(postalCodeMatches('*', '01310-100')).toBe(false);
  });

  it('prefers the most specific zone', () => {
    const zones = [
      { name: 'Centro', pincodes: ['01*'] },
      { name: 'Paulista', pincodes: ['013*'] },
      { name: 'Prédio', pincodes: ['01310-100'] },
    ];
    expect(findZoneForPostalCode(zones, '01310100')?.name).toBe('Prédio');
    expect(findZoneForPostalCode(zones, '01311000')?.name).toBe('Paulista');
    expect(findZoneForPostalCode(zones, '01001000')?.name).toBe('Centro');
    expect(findZoneForPostalCode(zones, '04001000')).toBeUndefined();
  });
});
