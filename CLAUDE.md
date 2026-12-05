Projeto para seleção de um projeto do Github já desenvolvido de um QRcode menu com ferramenta de gestão de pedidos para restaurantes + customização para adequação no mercado BR

## Decisão
- Base: fork de [Raktim94/orderrestro](https://github.com/Raktim94/orderrestro) em https://github.com/matheusfdomingues77-dotcom/orderrestrostone.
  - Remote `origin` = fork; remote `upstream` = original.
  - Branch padrão: `master`.
- Stack:
  - pnpm workspaces + turbo;
  - `apps/backend` com NestJS + Prisma + Postgres;
  - `apps/web` com Next.js.
- Hospedagem: web, no domínio da Largestone Group ou no domínio do cliente.
- Licença AGPL-3.0: o código modificado precisa ficar público (fork público + link para o código-fonte no app).
- O nome e o logo "NodeDR OrderRestro" não são licenciados: o produto BR precisa de marca própria (ver `COMMERCIAL-LICENSE.md`).

## Escopo da v1 (mercado BR)
- Pedido na mesa via QR e garçom lançando pedido na mesa.
- Cozinha (KDS).
- Pagamento Pix (BR Code estático + gateway com webhook, começando pelo Mercado Pago).
- Delivery e retirada com CEP.
- Fechamento de conta com 10% de serviço e divisão por pessoa.
- Formatos BR: R$, datas dd/mm/aaaa, America/Sao_Paulo, CPF/CNPJ.

## Comandos
- Subir tudo: `docker compose up -d --build`.
  - Web em http://localhost:1995.
  - O `.env` local vem do `.env.example`, com segredos aleatórios, e nunca é commitado.
- Logs: `docker compose logs -f backend`.
- Dev sem Docker: ver "Local dev" no `README.md` (`pnpm install`, Node 26 e pnpm 12 instalados via npm).

## Pontos de extensão
- Pix estático: `apps/backend/src/modules/orders/upi.ts` (QR EMV da UPI, mesmo formato base do BR Code).
- Gateways de pagamento: `apps/backend/src/payment-gateways/adapters/` (`adapter.ts`, `registry.ts`).
- Delivery (pincode → CEP): `apps/backend/src/modules/delivery/`.
- Migrations: `apps/backend/prisma/migrations/`.
