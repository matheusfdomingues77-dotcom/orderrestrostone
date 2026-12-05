import { createHash, createHmac } from 'crypto';
import { mercadoPagoAdapter as mp } from './adapters/mercadopago.adapter';
import { getAdapter } from './adapters/registry';
import { BUILTIN_CATALOG } from './catalog-data';
import { GatewayError } from './adapters/adapter';

const ctx = (mode: 'TEST' | 'LIVE' = 'TEST') => ({
  mode,
  credentials: { accessToken: 'APP_USR-123', webhookSecret: 'whs3cret' },
});

const sign = (secret: string, manifest: string) =>
  createHmac('sha256', secret).update(manifest).digest('hex');

function reply(body: unknown, status = 200) {
  return jest
    .spyOn(global, 'fetch')
    .mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify(body), { status })),
    );
}

describe('Mercado Pago adapter', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is registered and listed for Brazil only', () => {
    expect(getAdapter('mercadopago')).toBe(mp);
    const row = BUILTIN_CATALOG.find((r) => r.key === 'mercadopago');
    expect(row?.countries).toEqual(['BR']);
  });

  it('checks the token shape per mode', () => {
    const v = mp.fields.find((f) => f.key === 'accessToken')!.validate!;
    expect(v('APP_USR-1', 'LIVE')).toBeNull();
    expect(v('TEST-1', 'TEST')).toBeNull();
    expect(v('TEST-1', 'LIVE')).toMatch(/test token/);
    expect(v('sk_live_x', 'LIVE')).toMatch(/APP_USR/);
  });

  describe('webhook', () => {
    const body = JSON.stringify({
      action: 'payment.updated',
      type: 'payment',
      id: 99,
      data: { id: '1234567' },
    });
    const ts = '1704908010';
    const manifest = `id:1234567;request-id:req-1;ts:${ts};`;
    const headers = (sig: string) => ({
      'x-signature': `ts=${ts},v1=${sig}`,
      'x-request-id': 'req-1',
    });

    it('accepts a valid signature and names the MP payment', () => {
      const v = mp.verifyWebhook(
        ctx(),
        headers(sign('whs3cret', manifest)),
        body,
      );
      expect(v.providerRef).toBeNull();
      expect(v.providerObjectId).toBe('1234567');
      expect(v.eventId).toBe(createHash('sha256').update(body).digest('hex'));
    });

    it('rejects wrong secret, tampered id, missing header', () => {
      expect(() =>
        mp.verifyWebhook(ctx(), headers(sign('other', manifest)), body),
      ).toThrow(GatewayError);
      expect(() =>
        mp.verifyWebhook(
          ctx(),
          headers(sign('whs3cret', manifest)),
          body.replace('1234567', '7654321'),
        ),
      ).toThrow(/mismatch/);
      expect(() => mp.verifyWebhook(ctx(), {}, body)).toThrow(/Missing/);
      expect(() =>
        mp.verifyWebhook(ctx(), { 'x-signature': 'garbage' }, body),
      ).toThrow(/Malformed/);
    });

    it('ignores events that are not about a payment', () => {
      const other = JSON.stringify({ type: 'plan', data: { id: 'abc' } });
      const v = mp.verifyWebhook(
        ctx(),
        headers(sign('whs3cret', `id:abc;request-id:req-1;ts:${ts};`)),
        other,
      );
      expect(v.providerObjectId).toBeNull();
    });

    it('resolves the payment to our reference with the merchant token', async () => {
      const f = reply({ id: 1234567, external_reference: 'gp_1' });
      await expect(mp.resolveProviderRef!(ctx(), '1234567')).resolves.toBe(
        'gp_1',
      );
      const [url, init] = f.mock.calls[0];
      expect(String(url)).toBe(
        'https://api.mercadopago.com/v1/payments/1234567',
      );
      expect((init!.headers as Record<string, string>).Authorization).toBe(
        'Bearer APP_USR-123',
      );
    });
  });

  it('creates a Checkout Pro preference in reais with our reference', async () => {
    const f = reply({ id: 'pref-1', init_point: 'https://mp.test/checkout' });
    const r = await mp.createPayment(ctx(), {
      amountMinor: 24200,
      currency: 'BRL',
      reference: 'gp_1',
      description: 'Bistro - order 0001',
      returnUrl: 'http://localhost:1995/pay/return?gp=gp_1',
      notifyUrl: 'http://localhost:1995/api/v1/payment-gateways/webhook/r/mercadopago/TEST',
    });
    expect(r).toEqual({
      providerRef: 'gp_1',
      checkoutUrl: 'https://mp.test/checkout',
    });
    const init = f.mock.calls[0][1]!;
    const sent = JSON.parse(String(init.body)) as Record<string, unknown> & {
      items: { unit_price: number; currency_id: string }[];
    };
    expect(sent.items[0]).toMatchObject({ unit_price: 242, currency_id: 'BRL' });
    expect(sent.external_reference).toBe('gp_1');
    // localhost: Mercado Pago would refuse these, so they are left out
    expect(sent.notification_url).toBeUndefined();
    expect(sent.auto_return).toBeUndefined();
    expect((init.headers as Record<string, string>)['X-Idempotency-Key']).toBe(
      'gp_1',
    );
  });

  it('sends notification_url and auto_return for a public HTTPS app', async () => {
    const f = reply({ id: 'p', init_point: 'https://mp.test/c' });
    await mp.createPayment(ctx(), {
      amountMinor: 100,
      currency: 'BRL',
      reference: 'gp_2',
      description: 'x',
      returnUrl: 'https://bistro.largestone.example/pay/return?gp=gp_2',
      notifyUrl: 'https://bistro.largestone.example/api/v1/payment-gateways/webhook/r/mercadopago/LIVE',
    });
    const sent = JSON.parse(String(f.mock.calls[0][1]!.body)) as Record<
      string,
      unknown
    >;
    expect(sent.auto_return).toBe('approved');
    expect(sent.notification_url).toContain('/webhook/r/mercadopago/LIVE');
  });

  it('status: approved payment with our reference is PAID, else PENDING', async () => {
    reply({
      results: [
        { id: 2, status: 'rejected', transaction_amount: 242, currency_id: 'BRL', external_reference: 'gp_1' },
        { id: 3, status: 'approved', transaction_amount: 242, currency_id: 'BRL', external_reference: 'gp_1' },
        { id: 4, status: 'approved', transaction_amount: 9, currency_id: 'BRL', external_reference: 'someone-else' },
      ],
    });
    await expect(mp.fetchStatus(ctx(), 'gp_1')).resolves.toMatchObject({
      state: 'PAID',
      paidMinor: 24200,
      currency: 'BRL',
      reference: 'gp_1',
      providerPaymentId: '3',
    });
    jest.restoreAllMocks();
    reply({
      results: [
        { id: 2, status: 'rejected', transaction_amount: 242, currency_id: 'BRL', external_reference: 'gp_1' },
      ],
    });
    await expect(mp.fetchStatus(ctx(), 'gp_1')).resolves.toMatchObject({
      state: 'PENDING',
      paidMinor: 0,
    });
  });

  it('refunds in reais and can look the refund up again', async () => {
    const f = reply({ id: 77, status: 'approved' });
    const r = await mp.refund!(ctx(), {
      providerPaymentId: '3',
      amountMinor: 1050,
      currency: 'BRL',
      reference: 'rf_1',
    });
    expect(r).toEqual({ providerRefundId: '3:77', state: 'DONE' });
    expect(JSON.parse(String(f.mock.calls[0][1]!.body))).toEqual({
      amount: 10.5,
    });
    jest.restoreAllMocks();
    const g = reply({ id: 77, status: 'approved' });
    await expect(mp.fetchRefundStatus!(ctx(), '3:77')).resolves.toEqual({
      providerRefundId: '3:77',
      state: 'DONE',
    });
    expect(String(g.mock.calls[0][0])).toContain('/v1/payments/3/refunds/77');
  });
});
