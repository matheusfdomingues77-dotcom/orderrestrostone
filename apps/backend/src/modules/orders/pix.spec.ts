import {
  buildPixPayload,
  crc16Ccitt,
  normalizePixKey,
  restaurantSettingsSchema,
} from '@nodedr-restaurant/types';
import { pixForBill } from './pix';

describe('Pix BR Code', () => {
  it('matches the Banco Central reference payload (CRC included)', () => {
    expect(
      buildPixPayload({
        key: '123e4567-e12b-12d1-a456-426655440000',
        merchantName: 'Fulano de Tal',
        merchantCity: 'BRASILIA',
      }),
    ).toBe(
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D',
    );
  });

  it('computes CRC16-CCITT-FALSE', () => {
    expect(crc16Ccitt('123456789')).toBe('29B1');
  });

  it('adds the amount, strips accents and trims name/city/txid', () => {
    const p = buildPixPayload({
      key: '11.222.333/0001-81',
      merchantName: 'Padaria São João da Esquina Ltda',
      merchantCity: 'São José dos Campos',
      amount: 242,
      txid: '20261205-0001',
    });
    expect(p).toContain('011411222333000181');
    expect(p).toContain('5406242.00');
    expect(p).toContain('5925Padaria Sao Joao da Esqui');
    expect(p).toContain('6015Sao Jose dos Ca');
    expect(p).toContain('62160512202612050001');
    expect(p.slice(-4)).toBe(crc16Ccitt(p.slice(0, -4)));
  });

  it('normalizes every key kind and rejects junk', () => {
    expect(normalizePixKey('529.982.247-25')).toEqual({
      kind: 'CPF',
      key: '52998224725',
    });
    expect(normalizePixKey(' Caixa@Restaurante.com.br ')).toEqual({
      kind: 'EMAIL',
      key: 'caixa@restaurante.com.br',
    });
    expect(normalizePixKey('+55 (11) 98765-4321')).toEqual({
      kind: 'PHONE',
      key: '+5511987654321',
    });
    expect(normalizePixKey('11987654321')?.kind).toBe('PHONE');
    expect(normalizePixKey('529.982.247-24')).toBeNull();
    expect(normalizePixKey('nope')).toBeNull();
    expect(normalizePixKey('')).toBeNull();
  });

  it('settings store the normalized key and refuse an invalid one', () => {
    expect(
      restaurantSettingsSchema.parse({ pixKey: '11.222.333/0001-81' }).pixKey,
    ).toBe('11222333000181');
    expect(
      restaurantSettingsSchema.safeParse({ pixKey: 'x@y' }).success,
    ).toBe(false);
  });

  it('pixForBill only for an open BRL bill with a key and something due', () => {
    const base = {
      currency: 'BRL',
      pixKey: 'caixa@restaurante.com.br',
      merchantName: 'Bistro',
      merchantCity: 'Sao Paulo',
      orderNumber: '20261205-0001',
      balanceDue: 99.9,
      isProvisional: true,
    };
    const pix = pixForBill(base)!;
    expect(pix.scheme).toBe('PIX');
    expect(pix.amountText).toBe('R$ 99,90');
    expect(pix.uri).toContain('540599.90');
    expect(pixForBill({ ...base, currency: 'INR' })).toBeNull();
    expect(pixForBill({ ...base, pixKey: null })).toBeNull();
    expect(pixForBill({ ...base, pixKey: 'bad' })).toBeNull();
    expect(pixForBill({ ...base, isProvisional: false })).toBeNull();
    expect(pixForBill({ ...base, balanceDue: 0 })).toBeNull();
  });
});
