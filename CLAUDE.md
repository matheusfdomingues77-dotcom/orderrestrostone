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
- Marca: **Largestone Comanda**, definida em `apps/web/lib/brand.ts` (nome, links e código-fonte). O logo provisório fica em `public/logo.png` e `public/icons/`.
  - Identificadores técnicos continuam `OrderRestro`/`nodedr`: cabeçalhos `X-OrderRestro-*`, chaves de armazenamento e o escopo `@nodedr-restaurant`.
  - Textos sobre o app de celular continuam citando "OrderRestro", porque o app é o da NodeDR.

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
- pnpm: use `npx -y pnpm@11.10.0 ...` (o pnpm 12 global não baixa o engine fixado).
- Typecheck: `npx -y pnpm@11.10.0 turbo run typecheck --filter=@nodedr-restaurant/types --filter=./apps/backend --filter=./apps/web --ui=stream`.
- Testes: `npx -y pnpm@11.10.0 exec jest --silent` em `apps/backend`; `npx -y pnpm@11.10.0 test` em `apps/web`.
- i18n do painel: `apps/web/lib/i18n/staff/{pt,es,fr,it}.json` precisam ter as mesmas chaves; textos literais em JSX quebram `staff-i18n.test.ts`.

## Hospedagem (produção)
- `deploy/`: uma stack isolada por restaurante (Postgres + backend + web) atrás de um Caddy com HTTPS automático. Runbook e checklist de onboarding em `deploy/README.md`.
- Scripts: `build.sh`, `update.sh`, `new-client.sh <slug> [dominio]`, `backup.sh`.
- Demonstração pública: `demo.sh <slug> [dominio]` sobe com `DEMO_MODE=true` e dados BR de `deploy/demo/seed-br.mjs`.
  - `demo-reset.sh <slug>` apaga o banco e semeia de novo (cron a cada 3 h). Só roda em stacks de demo.
  - Fotos dos pratos em `deploy/demo/fotos/` (Wikimedia Commons, CC BY/CC BY-SA/CC0; créditos em `CREDITOS.md`). O reset copia as fotos para o container e o seed as envia pelo upload. Ao trocar uma foto, atualize o `CREDITOS.md`.
  - A demo oficial roda no PC da Largestone, atrás de um Cloudflare Tunnel (`democomanda.largestonegroup.com`). Tarefas do Windows `ComandaDemo-Tunnel` e `ComandaDemo-Reset` (scripts em `C:\Users\Mathan\comanda-demo\`, fora do repositório).
  - Entrada sem senha: `/demo`.
- Segredos ficam em `deploy/.env` e `deploy/clients/` (git-ignored).
- Atualizador do app desligado (`UPDATE_CHECK=off`): quem atualiza é a Largestone.
- Testar no Windows (Git Bash): `export MSYS2_ARG_CONV_EXCL="ors-;/etc;/uploads"`, com `BASE_DOMAIN=localhost`.

## Pontos de extensão
- Pix: `packages/types/src/pix.ts` (BR Code) e `apps/backend/src/modules/orders/pix.ts`. O método `UPI` é exibido como "Pix" quando a moeda é BRL.
- Gateways de pagamento: `apps/backend/src/payment-gateways/adapters/` (`adapter.ts`, `registry.ts`, `mercadopago.adapter.ts`).
- Delivery (pincode → CEP): `apps/backend/src/modules/delivery/`.
- Migrations: `apps/backend/prisma/migrations/`.
