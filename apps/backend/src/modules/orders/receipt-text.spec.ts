import { readJob } from './escpos/read-job';
import { buildReceiptEscPosJob } from './escpos-receipt';
import { buildReceiptHtml } from './receipt.html';
import { receiptLang, receiptText } from './receipt-text';

const branch = (taxRegime: 'BRAZIL' | 'ES_IVA') => ({
  name: 'Centro',
  address: null,
  phone: '11 3333-4444',
  gstNumber: null,
  taxRegime,
  taxMode: 'INCLUSIVE' as const,
  taxLabel: null,
  taxId: '11222333000181',
});

const order = {
  orderNumber: '20261205-0001',
  type: 'DINE_IN',
  createdAt: new Date('2026-12-05T15:00:00Z'),
  table: { label: 'Mesa 1' },
  customer: null,
  subtotal: 220,
  discountAmount: 0,
  taxAmount: 33.56,
  tipAmount: 22,
  loyaltyPointsRedeemed: 0,
  loyaltyDiscountAmount: 0,
  totalAmount: 242,
  isProvisional: false,
  amountPaid: 242,
  balanceDue: 0,
  items: [
    {
      nameSnapshot: 'Moqueca',
      quantity: 1,
      unitPriceSnapshot: 220,
      lineTotal: 220,
      taxRateSnapshot: 18,
      modifiers: [],
    },
  ],
  payments: [{ method: 'UPI', amount: 242 }],
};

describe('receipt language', () => {
  it('Portuguese for a Brazilian branch or a pt locale, English otherwise', () => {
    expect(receiptLang(undefined, 'BRAZIL')).toBe('pt');
    expect(receiptLang('pt-BR', 'ES_IVA')).toBe('pt');
    expect(receiptLang('en', 'BRAZIL')).toBe('en');
    expect(receiptLang(undefined, 'INDIA_GST')).toBe('en');
    expect(receiptText('pt').paid('UPI')).toBe('Pago (Pix)');
    expect(receiptText('pt').orderType('DINE_IN')).toBe('Consumo no local');
  });

  it('HTML receipt of a Brazilian branch is in Portuguese with pt-BR formats', () => {
    const html = buildReceiptHtml({
      restaurantName: 'Bistro',
      currency: 'BRL',
      timeZone: 'America/Sao_Paulo',
      branch: branch('BRAZIL'),
      order,
    });
    for (const text of [
      'Tel.: 11 3333-4444',
      'Pedido: #20261205-0001 · Consumo no local',
      'Mesa: Mesa 1',
      '<th>Item</th><th class="num">Qtd</th>',
      'Serviço / gorjeta',
      '>TOTAL<',
      'Pago (Pix)',
      'Saldo a pagar',
      'Obrigado pela preferência! Volte sempre.',
      '05/12/2026',
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/R\$\s242,00/);
    expect(html).not.toContain('GRAND TOTAL');
  });

  it('an open bill says it is not a receipt, in Portuguese', () => {
    const html = buildReceiptHtml({
      restaurantName: 'Bistro',
      currency: 'BRL',
      branch: branch('BRAZIL'),
      order: { ...order, isProvisional: true, amountPaid: 0, balanceDue: 242, payments: [] },
    });
    expect(html).toContain('TOTAL A PAGAR');
    expect(html).toContain('não é comprovante de pagamento');
  });

  it('thermal receipt of a Brazilian branch is in Portuguese, accents included', () => {
    const job = buildReceiptEscPosJob({
      restaurantName: 'Bistro',
      currency: 'BRL',
      branch: branch('BRAZIL'),
      order: { ...order, createdAt: order.createdAt },
    });
    const { text } = readJob(job.buffer);
    expect(text).toContain('Pedido: #20261205-0001 - Consumo no local');
    expect(text).toContain('Serviço / gorjeta');
    expect(text).toContain('Pago (Pix)');
    expect(text).toContain('Obrigado pela preferência! Volte sempre.');
    expect(text).toContain('R$ 242,00');
    expect(job.unsupportedChars).toEqual([]);
  });

  it('a non-Brazilian branch keeps the English wording', () => {
    const html = buildReceiptHtml({
      restaurantName: 'Bar',
      currency: 'EUR',
      branch: branch('ES_IVA'),
      order,
    });
    expect(html).toContain('Order: #20261205-0001 · DINE IN');
    expect(html).toContain('GRAND TOTAL');
    expect(html).toContain('Paid (UPI)');
  });
});
