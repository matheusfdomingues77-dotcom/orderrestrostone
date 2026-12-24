import { buildPixPayload, normalizePixKey } from '@nodedr-restaurant/types';
import type { ReceiptUpi } from './upi';

/**
 * The "scan to pay" Pix block for a bill that is not paid yet (BR Code with
 * the amount still due). Null unless the restaurant bills in BRL, has a valid
 * Pix key and something is still owed on an open bill.
 */
export function pixForBill(opts: {
  currency: string;
  pixKey: string | null | undefined;
  merchantName: string | null | undefined;
  merchantCity: string | null | undefined;
  orderNumber: string;
  balanceDue: number;
  isProvisional: boolean;
}): ReceiptUpi | null {
  if (
    opts.currency.toUpperCase() !== 'BRL' ||
    !normalizePixKey(opts.pixKey) ||
    !opts.isProvisional ||
    !(opts.balanceDue > 0)
  )
    return null;
  const payee = opts.merchantName?.trim() || null;
  return {
    scheme: 'PIX',
    uri: buildPixPayload({
      key: opts.pixKey!,
      merchantName: payee ?? '',
      merchantCity: opts.merchantCity ?? '',
      amount: opts.balanceDue,
      txid: opts.orderNumber,
    }),
    amountText: `R$ ${opts.balanceDue.toFixed(2).replace('.', ',')}`,
    payee,
  };
}
