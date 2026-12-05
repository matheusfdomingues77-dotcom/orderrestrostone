import { createHash } from 'crypto';
import {
  GatewayError,
  type CreatePaymentInput,
  type CreatePaymentResult,
  type GatewayContext,
  type PaymentGatewayAdapter,
  type RefundInput,
  type RefundRemoteStatus,
  type RefundResult,
  type RemoteStatus,
  type TestOutcome,
  type VerifiedWebhook,
} from './adapter';
import { gatewayFetch } from './http';
import { hmacHex, safeEqual } from './signature';
import { fromMinor, toMinor } from '../money';

// Mercado Pago Checkout Pro (hosted page: Pix QR / copia e cola, cards,
// Mercado Pago balance). Docs:
//   https://www.mercadopago.com.br/developers/pt/reference/preferences/_checkout_preferences/post
//   https://www.mercadopago.com.br/developers/pt/reference/payments/_payments_search/get
//   https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks
//
// Our GatewayPayment id travels as `external_reference` and is also the
// providerRef: a preference can be paid by several attempts (a declined card,
// then Pix), so status is read from the payments that carry our reference.
const API = 'https://api.mercadopago.com';

const auth = (c: GatewayContext) => ({
  Authorization: `Bearer ${c.credentials.accessToken}`,
});

interface MpPayment {
  id: number | string;
  status: string; // approved | pending | in_process | authorized | rejected | cancelled | refunded | charged_back
  transaction_amount: number;
  currency_id: string;
  external_reference: string | null;
}

const isPublicHttps = (url: string) => {
  try {
    const u = new URL(url);
    return (
      u.protocol === 'https:' &&
      !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
    );
  } catch {
    return false;
  }
};

/** `ts=...,v1=...` → { ts, v1 } */
function parseSignature(header: string): { ts: string; v1: string } | null {
  let ts = '';
  let v1 = '';
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === 'ts') ts = v;
    else if (k === 'v1') v1 = v;
  }
  return ts && v1 ? { ts, v1 } : null;
}

export const mercadoPagoAdapter: PaymentGatewayAdapter = {
  key: 'mercadopago',
  name: 'Mercado Pago',
  docsUrl:
    'https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/landing',
  integration: 'Mercado Pago Checkout Pro (Pix, cards, Mercado Pago balance)',
  limitations: [
    'Boleto is turned off: it takes days to clear, so it cannot settle a bill.',
    'Webhooks need the app to be reachable over public HTTPS; locally, status is checked by polling.',
    'Refunds go back through the Mercado Pago API (Pix and cards).',
  ],
  fields: [
    {
      key: 'accessToken',
      label: 'Access token',
      secret: true,
      required: true,
      help: 'Suas integrações → your application → Credenciais de produção (or de teste). Starts with APP_USR- (or TEST-).',
      validate: (v, mode) => {
        if (!/^(APP_USR|TEST)-/.test(v))
          return 'A Mercado Pago access token starts with APP_USR- or TEST-';
        if (mode === 'LIVE' && v.startsWith('TEST-'))
          return 'This is a test token; use the production credentials for Live';
        return null;
      },
    },
    {
      key: 'webhookSecret',
      label: 'Webhook secret signature',
      secret: true,
      required: true,
      help: 'Suas integrações → Webhooks → Configurar notificações: enable the "Pagamentos" event, paste the webhook URL shown here and copy the "Assinatura secreta".',
    },
  ],

  async testConnection(ctx): Promise<TestOutcome> {
    try {
      const me = await gatewayFetch<{ id?: number; site_id?: string }>(
        `${API}/users/me`,
        { headers: auth(ctx) },
      );
      return {
        ok: true,
        message: `Mercado Pago accepted the token (account ${me.id ?? '?'}${me.site_id ? `, ${me.site_id}` : ''}).`,
      };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  },

  async createPayment(
    ctx,
    i: CreatePaymentInput,
  ): Promise<CreatePaymentResult> {
    const publicReturn = isPublicHttps(i.returnUrl);
    const body = {
      items: [
        {
          id: i.reference,
          title: i.description.slice(0, 250),
          quantity: 1,
          currency_id: i.currency.toUpperCase(),
          unit_price: fromMinor(i.amountMinor, i.currency),
        },
      ],
      external_reference: i.reference,
      ...(i.customer?.name ? { payer: { name: i.customer.name } } : {}),
      payment_methods: { excluded_payment_types: [{ id: 'ticket' }] },
      back_urls: {
        success: i.returnUrl,
        pending: i.returnUrl,
        failure: i.returnUrl,
      },
      // Mercado Pago refuses auto_return / notification_url that are not public HTTPS.
      ...(publicReturn ? { auto_return: 'approved' } : {}),
      ...(isPublicHttps(i.notifyUrl) ? { notification_url: i.notifyUrl } : {}),
    };
    const r = await gatewayFetch<{ id?: string; init_point?: string }>(
      `${API}/checkout/preferences`,
      {
        method: 'POST',
        headers: {
          ...auth(ctx),
          'Content-Type': 'application/json',
          'X-Idempotency-Key': i.reference,
        },
        body: JSON.stringify(body),
      },
    );
    if (!r.id || !r.init_point)
      throw new GatewayError('Mercado Pago returned no checkout URL');
    return { providerRef: i.reference, checkoutUrl: r.init_point };
  },

  async fetchStatus(ctx, providerRef): Promise<RemoteStatus> {
    const q = new URLSearchParams({
      external_reference: providerRef,
      sort: 'date_created',
      criteria: 'desc',
    });
    const r = await gatewayFetch<{ results?: MpPayment[] }>(
      `${API}/v1/payments/search?${q.toString()}`,
      { headers: auth(ctx) },
    );
    // Only payments that really carry our reference count.
    const payments = (r.results ?? []).filter(
      (p) => p.external_reference === providerRef,
    );
    const paid = payments.find((p) => p.status === 'approved');
    if (paid) {
      const amount = toMinor(paid.transaction_amount, paid.currency_id);
      return {
        state: 'PAID',
        paidMinor: amount,
        requestedMinor: amount,
        currency: paid.currency_id.toUpperCase(),
        reference: paid.external_reference,
        providerPaymentId: String(paid.id),
      };
    }
    // Declined attempts leave the checkout open for another try: still pending.
    return {
      state: 'PENDING',
      paidMinor: 0,
      requestedMinor: 0,
      currency: (payments[0]?.currency_id ?? '').toUpperCase(),
      reference: providerRef,
      providerPaymentId: null,
    };
  },

  async refund(ctx, i: RefundInput): Promise<RefundResult> {
    const r = await gatewayFetch<{ id: number | string; status: string }>(
      `${API}/v1/payments/${encodeURIComponent(i.providerPaymentId)}/refunds`,
      {
        method: 'POST',
        headers: {
          ...auth(ctx),
          'Content-Type': 'application/json',
          // Same key on a retry returns the same refund, never a second one.
          'X-Idempotency-Key': `refund-${i.reference}`,
        },
        body: JSON.stringify({ amount: fromMinor(i.amountMinor, i.currency) }),
      },
    );
    if (r.status === 'rejected' || r.status === 'cancelled') {
      throw new GatewayError(
        `Mercado Pago could not refund this payment (${r.status})`,
        400,
      );
    }
    return {
      // The refund lookup needs the payment id too, so both travel together.
      providerRefundId: `${i.providerPaymentId}:${r.id}`,
      state: r.status === 'approved' ? 'DONE' : 'PENDING',
    };
  },

  async fetchRefundStatus(ctx, providerRefundId): Promise<RefundRemoteStatus> {
    const [paymentId, refundId] = providerRefundId.split(':');
    if (!paymentId || !refundId)
      throw new GatewayError('Unknown Mercado Pago refund id', 400);
    const r = await gatewayFetch<{ id: number | string; status: string }>(
      `${API}/v1/payments/${encodeURIComponent(paymentId)}/refunds/${encodeURIComponent(refundId)}`,
      { headers: auth(ctx) },
    );
    return {
      providerRefundId,
      state:
        r.status === 'approved'
          ? 'DONE'
          : ['rejected', 'cancelled'].includes(r.status)
            ? 'FAILED'
            : 'PENDING',
    };
  },

  // x-signature: "ts=<unix>,v1=<hex>"; v1 = HMAC-SHA256(secret,
  // "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"). Mercado Pago retries a
  // notification with its original ts, so no freshness window is enforced: a
  // replay can only trigger a status lookup, never decide an outcome.
  verifyWebhook(ctx, headers, rawBody): VerifiedWebhook {
    const secret = ctx.credentials.webhookSecret;
    const header = headers['x-signature'];
    if (!secret || !header) throw new GatewayError('Missing webhook signature');
    const sig = parseSignature(header);
    if (!sig) throw new GatewayError('Malformed webhook signature');
    let ev: { type?: string; action?: string; data?: { id?: string | number } };
    try {
      ev = JSON.parse(rawBody) as typeof ev;
    } catch {
      throw new GatewayError('Malformed webhook body');
    }
    const rawId = ev.data?.id != null ? String(ev.data.id) : '';
    const dataId = /^[a-z0-9]+$/i.test(rawId) ? rawId.toLowerCase() : rawId;
    const requestId = headers['x-request-id'];
    const manifest =
      (dataId ? `id:${dataId};` : '') +
      (requestId ? `request-id:${requestId};` : '') +
      `ts:${sig.ts};`;
    if (!safeEqual(sig.v1, hmacHex(secret, manifest))) {
      throw new GatewayError('Webhook signature mismatch');
    }
    const aboutPayment =
      (ev.type === 'payment' || ev.action?.startsWith('payment.')) && !!rawId;
    return {
      eventId: createHash('sha256').update(rawBody).digest('hex'),
      providerRef: null,
      providerObjectId: aboutPayment ? rawId : null,
    };
  },

  // The notification names Mercado Pago's payment id; our reference is the
  // payment's external_reference, read back with the merchant's own token.
  async resolveProviderRef(ctx, providerObjectId): Promise<string | null> {
    const p = await gatewayFetch<MpPayment>(
      `${API}/v1/payments/${encodeURIComponent(providerObjectId)}`,
      { headers: auth(ctx) },
    );
    return p.external_reference ?? null;
  },
};
