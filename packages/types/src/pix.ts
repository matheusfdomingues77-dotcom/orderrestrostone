import { z } from "zod";
import { isValidCnpj, isValidCpf } from "./br-document";

// Pix "BR Code" (static QR / copia e cola) per the Banco Central do Brasil
// "Manual de Padrões para Iniciação do Pix": an EMV merchant-presented QR
// payload whose last field is a CRC16-CCITT (0x1021, init 0xFFFF) checksum.

export type PixKeyKind = "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "EVP";

const EVP = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Normalizes a Pix key as the DICT stores it: CPF/CNPJ as digits, phone as
 * +55DDNNNNNNNNN, e-mail lower-cased, random key (EVP) lower-cased.
 * Returns null when the value is not a valid key of any kind.
 */
export function normalizePixKey(raw: string | null | undefined): { kind: PixKeyKind; key: string } | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  if (EVP.test(v)) return { kind: "EVP", key: v.toLowerCase() };
  if (v.includes("@")) return EMAIL.test(v) && v.length <= 77 ? { kind: "EMAIL", key: v.toLowerCase() } : null;
  const digits = v.replace(/\D/g, "");
  if (v.startsWith("+")) {
    return /^55\d{10,11}$/.test(digits) ? { kind: "PHONE", key: `+${digits}` } : null;
  }
  if (digits.length === 14 && isValidCnpj(digits)) return { kind: "CNPJ", key: digits };
  if (digits.length === 11 && isValidCpf(digits)) return { kind: "CPF", key: digits };
  // DDD + number typed without +55 (a CPF-shaped number that fails the check
  // digits is treated as a phone only when it looks like one: DDD 11-99).
  if ((digits.length === 10 || digits.length === 11) && /^[1-9][1-9]/.test(digits) && !/[.\-/]/.test(v)) {
    return { kind: "PHONE", key: `+55${digits}` };
  }
  return null;
}

export const pixKeySchema = z
  .string()
  .trim()
  .refine((v) => normalizePixKey(v) !== null, "Enter a valid Pix key (CPF, CNPJ, e-mail, +55 phone or random key)")
  .transform((v) => normalizePixKey(v)!.key);

/** CRC16-CCITT-FALSE, upper-case hex, 4 chars. */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, "0")}${value}`;

/** Merchant name/city: ASCII only (accents stripped), trimmed to the BR Code limits. */
function asciiText(value: string, max: number): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 .,\-&']/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

export interface PixPayloadInput {
  key: string;
  merchantName: string;
  merchantCity: string;
  /** In reais. Omitted or 0 = the payer types the amount. */
  amount?: number;
  /** Up to 25 letters/digits; "***" (none) when omitted. */
  txid?: string;
  description?: string;
}

/** Builds the Pix copia-e-cola string (also the QR content). Throws on an invalid key. */
export function buildPixPayload(input: PixPayloadInput): string {
  const key = normalizePixKey(input.key);
  if (!key) throw new Error("Invalid Pix key");
  const name = asciiText(input.merchantName, 25) || "RECEBEDOR";
  const city = asciiText(input.merchantCity, 15) || "BRASIL";
  const txid = (input.txid ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";

  let account = field("00", "br.gov.bcb.pix") + field("01", key.key);
  const room = 99 - account.length - 4; // id + length of the description field
  const description = input.description ? asciiText(input.description, Math.max(0, room)) : "";
  if (description) account += field("02", description);

  const amount = input.amount && input.amount > 0 ? input.amount.toFixed(2) : null;
  const body =
    field("00", "01") +
    field("26", account) +
    field("52", "0000") +
    field("53", "986") +
    (amount ? field("54", amount) : "") +
    field("58", "BR") +
    field("59", name) +
    field("60", city) +
    field("62", field("05", txid)) +
    "6304";
  return body + crc16Ccitt(body);
}

/** Masks a key for display: CPF ***.982.247-**, others shown as typed. */
export function describePixKey(raw: string | null | undefined): string | null {
  const k = normalizePixKey(raw);
  if (!k) return null;
  if (k.kind === "CPF") return `***.${k.key.slice(3, 6)}.${k.key.slice(6, 9)}-**`;
  if (k.kind === "CNPJ") return k.key.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  return k.key;
}
