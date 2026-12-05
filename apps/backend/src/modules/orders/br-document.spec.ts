import {
  brDocumentSchema,
  checkoutSchema,
  formatBrDocument,
  isValidCnpj,
  isValidCpf,
} from '@nodedr-restaurant/types';

describe('Brazilian documents (CPF na nota)', () => {
  it('validates CPF check digits', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('52998224725')).toBe(true);
    expect(isValidCpf('529.982.247-24')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('1234')).toBe(false);
  });

  it('validates CNPJ check digits', () => {
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    expect(isValidCnpj('11.222.333/0001-80')).toBe(false);
    expect(isValidCnpj('00.000.000/0000-00')).toBe(false);
  });

  it('formats and normalizes', () => {
    expect(formatBrDocument('52998224725')).toBe('529.982.247-25');
    expect(formatBrDocument('11222333000181')).toBe('11.222.333/0001-81');
    expect(brDocumentSchema.parse(' 529.982.247-25 ')).toBe('52998224725');
    expect(brDocumentSchema.safeParse('123').success).toBe(false);
  });

  it('is optional at checkout and stored as digits', () => {
    expect(checkoutSchema.parse({}).customerTaxId).toBeUndefined();
    expect(
      checkoutSchema.parse({ customerTaxId: '11.222.333/0001-81' }).customerTaxId,
    ).toBe('11222333000181');
    expect(
      checkoutSchema.safeParse({ customerTaxId: '529.982.247-24' }).success,
    ).toBe(false);
  });
});
