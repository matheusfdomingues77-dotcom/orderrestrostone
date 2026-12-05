// Brazilian CEP lookup through ViaCEP (https://viacep.com.br), a free public
// service. Called server-side: the web app's CSP only allows its own origin,
// and only the CEP itself (no customer data) leaves the server.

export interface CepAddress {
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
}

const VIACEP_TIMEOUT_MS = 4000;

/** Returns null for an invalid or unknown CEP, or when ViaCEP is unreachable. */
export async function lookupCep(
  rawCep: string,
  fetchImpl: typeof fetch = fetch,
): Promise<CepAddress | null> {
  const cep = rawCep.replace(/\D/g, '');
  if (cep.length !== 8) return null;
  try {
    const response = await fetchImpl(`https://viacep.com.br/ws/${cep}/json/`, {
      signal: AbortSignal.timeout(VIACEP_TIMEOUT_MS),
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    if (data.erro) return null;
    const text = (key: string) =>
      typeof data[key] === 'string' ? (data[key] as string) : '';
    return {
      cep: `${cep.slice(0, 5)}-${cep.slice(5)}`,
      street: text('logradouro'),
      neighborhood: text('bairro'),
      city: text('localidade'),
      state: text('uf'),
    };
  } catch {
    return null;
  }
}

/** "Rua X, Bairro, Cidade - UF" — the parts ViaCEP knows, without the number. */
export function formatCepAddress(address: CepAddress): string {
  const place = [address.city, address.state].filter(Boolean).join(' - ');
  return [address.street, address.neighborhood, place].filter(Boolean).join(', ');
}
