import { formatCepAddress, lookupCep } from './viacep';

const reply = (body: unknown, ok = true) =>
  jest.fn().mockResolvedValue({ ok, json: async () => body }) as unknown as typeof fetch;

describe('ViaCEP lookup', () => {
  it('maps a found CEP', async () => {
    const fetchImpl = reply({
      cep: '01310-100',
      logradouro: 'Avenida Paulista',
      bairro: 'Bela Vista',
      localidade: 'São Paulo',
      uf: 'SP',
    });
    const address = await lookupCep('01310-100', fetchImpl);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://viacep.com.br/ws/01310100/json/',
      expect.anything(),
    );
    expect(address).toEqual({
      cep: '01310-100',
      street: 'Avenida Paulista',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    });
    expect(formatCepAddress(address!)).toBe(
      'Avenida Paulista, Bela Vista, São Paulo - SP',
    );
  });

  it('rejects malformed CEPs without calling out', async () => {
    const fetchImpl = reply({});
    expect(await lookupCep('1234', fetchImpl)).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns null for unknown CEPs and failures', async () => {
    expect(await lookupCep('99999999', reply({ erro: true }))).toBeNull();
    expect(await lookupCep('99999999', reply({}, false))).toBeNull();
    const failing = jest.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    expect(await lookupCep('01310100', failing)).toBeNull();
  });
});
