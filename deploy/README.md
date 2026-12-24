# Hospedagem multi-cliente (Fase 3)

Cada restaurante roda numa **stack isolada**: Postgres, backend e web próprios. Um único **Caddy** na frente
cuida do HTTPS (certificados Let's Encrypt automáticos) para todos os domínios.

```
Internet ──443──▶ Caddy (ors-caddy) ──rede ors-edge──▶ ors-<slug>-web ──▶ backend ──▶ postgres
                    │                                   (uma stack por cliente, nada exposto no host)
                    └── <slug>.<BASE_DOMAIN>  e/ou  domínio do cliente (CNAME)
```

**Por que uma stack por cliente (e não um banco compartilhado):**
- Backup, restauração e atualização valem para o servidor inteiro dentro do app. Com uma stack por cliente, restaurar o
  backup de um restaurante não mexe em nenhum outro.
- Isolamento de dados (LGPD) por construção.
- Cada cliente tem o próprio `PUBLIC_BASE_URL`, que é o endereço usado pelo Mercado Pago no retorno e no webhook. Por
  isso o domínio próprio do cliente funciona sem truque.
- Custo: cerca de 0,6 a 1 GB de RAM por cliente em uso (há limites de memória no compose). É uma estimativa, ainda não
  medida em produção.

## Requisitos
- VPS Linux (Ubuntu 24.04 LTS ou Debian 12), x86_64.
  - Sugestão inicial: 4 vCPU, 8 GB de RAM e 80 GB de disco, para cerca de 5 a 8 restaurantes.
  - O build das imagens usa de 3 a 4 GB de RAM.
- Docker Engine com o plugin compose, além de `git` e `openssl`.
- Firewall liberando apenas as portas 22, 80 e 443:
  `ufw allow OpenSSH && ufw allow 80,443/tcp && ufw allow 443/udp && ufw enable`.
- DNS do domínio da Largestone: um registro **curinga** `*.<BASE_DOMAIN>  A  <IP da VPS>`.
  - Exemplo: `*.comanda.largestonegroup.com`.

## Instalação do servidor (uma vez)
```bash
sudo git clone https://github.com/matheusfdomingues77-dotcom/orderrestrostone.git /opt/orderrestrostone
cd /opt/orderrestrostone
git checkout master            # ou o branch/tag que vai para produção
cp deploy/.env.example deploy/.env && nano deploy/.env   # BASE_DOMAIN, ACME_EMAIL
chmod +x deploy/*.sh
deploy/update.sh               # constrói as imagens, sobe o Caddy e grava APP_VERSION
```

## Novo restaurante
```bash
deploy/new-client.sh bistro                         # https://bistro.<BASE_DOMAIN>
deploy/new-client.sh bistro pedidos.bistro.com.br   # + domínio próprio do cliente
```
Para usar o domínio próprio, o cliente cria **antes** o registro DNS
`pedidos.bistro.com.br  CNAME  bistro.<BASE_DOMAIN>`. Sem DNS apontando para a VPS, o certificado não é emitido.

O script faz o seguinte:
- gera os segredos em `deploy/clients/<slug>/.env` (com `chmod 600` e fora do git);
- sobe a stack e recarrega o Caddy;
- imprime o **token de primeiro acesso**, usado no `/signup` para criar o dono do restaurante.

Para acrescentar um domínio depois:
1. Edite `DOMAINS` e `PUBLIC_ORIGINS` no `.env` do cliente. Se o domínio novo virar o principal, edite também
   `PUBLIC_BASE_URL`.
2. Edite `deploy/proxy/sites/<slug>.caddy`.
3. Rode `deploy/update.sh "$APP_VERSION" <slug>` para recriar a stack com o `.env` novo. Se só o `.caddy` mudou,
   `docker exec ors-caddy caddy reload --config /etc/caddy/Caddyfile` basta.

## Checklist de onboarding (por restaurante)
1. [ ] **DNS:** subdomínio funcionando e, se houver, CNAME do domínio do cliente.
2. [ ] **Stack:** rodar `new-client.sh` e abrir o `/signup` com o token. Cadastrar restaurante e dono (e-mail e senha
   do cliente).
3. [ ] **Configurações → Restaurante:**
   - moeda `BRL`, fuso `America/Sao_Paulo`, logo;
   - **chave Pix**, nome e cidade do recebedor.
4. [ ] **Configurações → Unidade:**
   - regime **Brasil**, país `BR`, **CNPJ**, endereço e telefone;
   - **taxa de serviço** (ex.: 10%).
5. [ ] **Cardápio:** categorias, itens, fotos e modificadores. Dá para importar CSV (veja `docs/IMPORT.md`).
6. [ ] **Mesas:** cadastrar as mesas, **imprimir os QR codes** e colar nas mesas.
7. [ ] **Equipe:** garçons, caixa e cozinha (aba Equipe), cada um com o próprio login.
8. [ ] **Cozinha (KDS):** abrir a tela da cozinha no tablet e testar as estações de preparo.
9. [ ] **Impressora:** térmica de rede (IP e porta 9100) ou impressão pelo navegador.
10. [ ] **Delivery:** zonas por CEP (ex.: `013*`), taxa e pedido mínimo.
11. [ ] **Mercado Pago (opcional):** em Configurações → Pagamentos, informe o access token e a assinatura secreta.
    - Cadastre o webhook mostrado na tela no painel do Mercado Pago, com o evento "Pagamentos".
    - Faça um pagamento de teste.
12. [ ] **Teste de ponta a ponta:**
    - pedido pelo QR da mesa, passando pela cozinha, até ficar pronto;
    - garçom lançando pedido;
    - fechar a conta com 10%, dividir e pagar com Pix;
    - delivery com CEP.
13. [ ] **Backup:** conferir no dia seguinte se `BACKUP_DIR/<slug>` recebeu o arquivo.
14. [ ] **Segurança:** depois do primeiro acesso, apague a linha `SETUP_TOKEN=` do `.env` do cliente. O cadastro já
    fica fechado; isso só tira o segredo do disco.

## Atualizar (nova versão do código)
```bash
cd /opt/orderrestrostone && git pull
deploy/update.sh                 # build + backup + atualização de todos os clientes
deploy/update.sh br-abc123 bistro   # só um cliente, com uma versão já construída
```
O backend aplica as migrations do banco ao subir. O botão "Atualizar" dentro do app fica desligado
(`UPDATE_CHECK=off`, sem o serviço updater), porque quem atualiza é a Largestone. A versão rodando aparece em
Configurações.

## Backup e restauração
- **Agendar:** use `crontab -e` e adicione
  `30 3 * * * /opt/orderrestrostone/deploy/backup.sh >>/var/log/ors-backup.log 2>&1`.
- **O que é salvo:** `BACKUP_DIR/<slug>/<data>.dump` (banco) e `<data>.uploads.tgz` (fotos e logos). Os arquivos ficam
  guardados por `BACKUP_RETAIN_DAYS` dias.
- **Cópia fora da VPS (obrigatório):** por exemplo, com `rclone sync /var/backups/orderrestrostone remoto:ors-backups`
  no cron, para um bucket S3, Backblaze B2 ou Cloudflare R2.
  - O app também tem backup S3 por restaurante em Configurações → Backup.
- **Restaurar um cliente:**
  ```bash
  source deploy/lib.sh
  client_compose bistro stop backend web
  client_compose bistro exec -T postgres pg_restore -U nodedr -d nodedr_restaurant --clean --if-exists \
    < /var/backups/orderrestrostone/bistro/<data>.dump
  docker run --rm -i -v ors-bistro_uploads_data:/uploads alpine tar xzf - -C /uploads \
    < /var/backups/orderrestrostone/bistro/<data>.uploads.tgz
  client_compose bistro start backend web
  ```
  Teste a restauração num cliente de homologação antes de precisar dela de verdade.

## Demonstração pública
Uma stack de exemplo para o site da Largestone: o visitante entra sem cadastro, como dono de um restaurante
brasileiro fictício (cardápio, 12 mesas com QR, Pix, 10% de serviço, entrega por CEP e alguns pedidos).
A cada 3 horas os dados voltam ao estado original.

1. No DNS da Largestone (Hostinger), crie `demo.largestonegroup.com  A  <IP da VPS>`. O curinga do
   `BASE_DOMAIN` já cobre `demo.<BASE_DOMAIN>`.
2. Na VPS:
   ```bash
   deploy/demo.sh demo demo.largestonegroup.com
   ```
3. Agende a limpeza com a linha que o script mostra no final (`crontab -e`, em UTC).
4. No site, aponte o botão "Quero conhecer o sistema" para `https://demo.largestonegroup.com/demo`, que entra
   direto na demonstração.

Detalhes:
- Os dados vêm de `deploy/demo/seed-br.mjs` e podem ser editados à vontade.
- O modo demo (`DEMO_MODE=true`) bloqueia usuários, chaves de API, webhooks, uploads, backups e e-mail.
- A chave Pix da demo é aleatória e não pertence a ninguém: um app de banco lê o QR, mas não acha a chave.
- `deploy/demo-reset.sh` apaga o banco inteiro e por isso só roda em stacks com `DEMO_MODE=true`.
- O `update.sh` atualiza a demo junto com os clientes.

## Operação
- Ver logs com `source deploy/lib.sh && client_compose bistro logs -f backend`.
- Ver todos os containers com `docker ps --format '{{.Names}}\t{{.Status}}'`.
- **Remover um cliente:**
  1. Faça o backup final.
  2. Rode `client_compose <slug> down`. Para apagar os dados também, use `down -v`, que é irreversível.
  3. Apague `deploy/proxy/sites/<slug>.caddy` e recarregue o Caddy.

## Licença (AGPL-3.0)
Hospedar para clientes exige oferecer o código-fonte modificado. O fork público e o link "código-fonte" em
Configurações (que aponta para o fork) cumprem isso. Mantenha o fork atualizado com o que está em produção.
