// Printed bill / receipt wording (HTML and ESC/POS). English stays the
// default; a Brazilian branch (tax regime BRAZIL) or an explicit pt locale
// prints in Portuguese. Both printers' default code page (CP858) has every
// accented letter used here.

export type ReceiptLang = 'en' | 'pt';

export function receiptLang(
  locale: string | undefined,
  taxRegime: string | undefined,
): ReceiptLang {
  if (locale) return locale.toLowerCase().startsWith('pt') ? 'pt' : 'en';
  return taxRegime === 'BRAZIL' ? 'pt' : 'en';
}

/** Locale for dates and money when the caller did not pass one. */
export function receiptDisplayLocale(
  lang: ReceiptLang,
  locale: string | undefined,
): string | undefined {
  return locale ?? (lang === 'pt' ? 'pt-BR' : undefined);
}

export interface ReceiptText {
  phone: string;
  order: string;
  table: string;
  guest: string;
  orderType: (type: string) => string;
  item: string;
  qty: string;
  rate: string;
  amount: string;
  subtotal: string;
  discount: (percent?: number) => string;
  incl: string;
  loyalty: (points: number) => string;
  delivery: string;
  tip: string;
  totalDue: string;
  grandTotal: string;
  paid: (method: string) => string;
  received: string;
  change: string;
  amountPaid: string;
  balanceDue: string;
  scanUpi: string;
  scanPix: string;
  qrAmount: string;
  billFooter: string;
  thanksFooter: string;
}

const discount = (word: string) => (percent?: number) =>
  percent && percent > 0 ? `${word} (${Number(percent)}%)` : word;

const EN: ReceiptText = {
  phone: 'Ph',
  order: 'Order',
  table: 'Table',
  guest: 'Guest',
  orderType: (t) => t.replace('_', ' '),
  item: 'Item',
  qty: 'Qty',
  rate: 'Rate',
  amount: 'Amount',
  subtotal: 'Subtotal',
  discount: discount('Discount'),
  incl: 'incl.',
  loyalty: (n) => `Loyalty (${n} pts)`,
  delivery: 'Delivery',
  tip: 'Tip',
  totalDue: 'TOTAL DUE',
  grandTotal: 'GRAND TOTAL',
  paid: (m) => `Paid (${m})`,
  received: 'Received',
  change: 'Change',
  amountPaid: 'Amount paid',
  balanceDue: 'Balance due',
  scanUpi: 'Scan to pay by UPI',
  scanPix: 'Pague com Pix',
  qrAmount: 'Amount',
  billFooter: 'Bill only - not a receipt. Payment pending.',
  thanksFooter: 'Thank you! Visit again.',
};

const PT_ORDER_TYPES: Record<string, string> = {
  DINE_IN: 'Consumo no local',
  TAKEAWAY: 'Para viagem',
  DELIVERY: 'Entrega',
  DRIVE_THRU: 'Drive-thru',
  QR_ORDER: 'Pedido pelo QR',
  KIOSK: 'Totem',
  PHONE: 'Telefone',
};

// The UPI method is Pix in Brazil (see checkout-panel / pix.ts).
const PT_METHODS: Record<string, string> = {
  CASH: 'Dinheiro',
  CARD: 'Cartão',
  UPI: 'Pix',
  WALLET: 'Carteira digital',
  BANK_TRANSFER: 'Transferência',
  GIFT_CARD: 'Vale-presente',
  STORE_CREDIT: 'Crédito na loja',
  OTHER: 'Outro',
};

const PT: ReceiptText = {
  phone: 'Tel.',
  order: 'Pedido',
  table: 'Mesa',
  guest: 'Cliente',
  orderType: (t) => PT_ORDER_TYPES[t] ?? t.replace('_', ' '),
  item: 'Item',
  qty: 'Qtd',
  rate: 'Unit.',
  amount: 'Valor',
  subtotal: 'Subtotal',
  discount: discount('Desconto'),
  incl: 'incl.',
  loyalty: (n) => `Fidelidade (${n} pts)`,
  delivery: 'Taxa de entrega',
  tip: 'Serviço / gorjeta',
  totalDue: 'TOTAL A PAGAR',
  grandTotal: 'TOTAL',
  paid: (m) => `Pago (${PT_METHODS[m] ?? m})`,
  received: 'Recebido',
  change: 'Troco',
  amountPaid: 'Valor pago',
  balanceDue: 'Saldo a pagar',
  scanUpi: 'Scan to pay by UPI',
  scanPix: 'Pague com Pix',
  qrAmount: 'Valor',
  billFooter: 'Conferência de conta - não é comprovante de pagamento.',
  thanksFooter: 'Obrigado pela preferência! Volte sempre.',
};

export const receiptText = (lang: ReceiptLang): ReceiptText =>
  lang === 'pt' ? PT : EN;
