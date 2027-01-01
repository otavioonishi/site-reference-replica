# Hospedagem própria

O app precisa de um **servidor** (não é site estático): as server functions falam com a MisticPay e com o Supabase no servidor.

> **Vai hospedar na Cloudflare Workers (grátis)?** Vá direto à seção **6. Cloudflare Workers**.

## 1. Banco Supabase próprio

Crie um projeto em `supabase.com` e execute no **SQL Editor**:

```sql
CREATE TABLE public.ticket_orders (
  id uuid PRIMARY KEY,
  access_hash text NOT NULL,
  quantities jsonb NOT NULL,
  total_cents integer NOT NULL CHECK (total_cents > 0),
  provider_id text UNIQUE,
  payment_url text,
  status text NOT NULL DEFAULT 'CREATING',
  dev_mode boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ticket_orders TO service_role;
ALTER TABLE public.ticket_orders ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.ticket_orders IS 'Server-only guest orders. Access requires per-order capability; payment confirmation verified with provider.';
```

Não crie políticas públicas de RLS para `ticket_orders`: todo acesso passa pelo servidor com `service_role` e pela capability do pedido.

Em **Project Settings → API Keys**, obtenha `Project URL`, `Publishable key` (`sb_publishable_...`) e a `Secret key` (`sb_secret_...`).

## 2. Variáveis de ambiente

| Variável                        | Onde é usada                           |
| ------------------------------- | -------------------------------------- |
| `VITE_SUPABASE_URL`             | browser (build)                        |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | browser (build)                        |
| `SUPABASE_URL`                  | servidor                               |
| `SUPABASE_PUBLISHABLE_KEY`      | servidor                               |
| `SUPABASE_SERVICE_ROLE_KEY`     | servidor — use a `sb_secret_...`       |
| `MISTICPAY_PUBLIC_KEY`          | servidor — `pk_...`                    |
| `MISTICPAY_SECRET_KEY`          | servidor — `sk_...`                    |
| `PORT`                          | porta HTTP do servidor (padrão `3000`) |

As variáveis `VITE_*` são embutidas no bundle no `npm run build`; as demais devem existir no processo do servidor em produção. Nunca coloque segredos em arquivos versionados.

> **No Lovable:** o `.env` local não é sincronizado pelo GitHub. Cadastre `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MISTICPAY_PUBLIC_KEY` e `MISTICPAY_SECRET_KEY` nos **Secrets** do projeto Lovable e publique novamente; sem eles, clicar em "Gerar Pix" retorna "Configuração de pagamento incompleta neste ambiente".

### Conferir a configuração do pagamento

Antes de publicar (ou no servidor já publicado), rode:

```bash
npm run check:payment
```

O diagnóstico não imprime segredos nem cria cobrança: confere se as chaves da MisticPay e do Supabase estão presentes no formato certo, se a tabela `ticket_orders` responde pelo servidor e se a API da MisticPay aceita as credenciais numa consulta de transação inexistente. Corrija tudo que aparecer como `FALHA` antes do teste real. Em produção, rode com as variáveis de ambiente já carregadas (ou com um `.env` no diretório do comando).

### Proteções já aplicadas

- Limite de tentativas por IP nas funções de criar Pix, verificar pagamento e carregar ingressos (em memória, por instância do servidor). Atrás de proxy, o app usa o **último** IP do `X-Forwarded-For` (o que o proxy acrescentou) e ignora o IP da conexão quando ela vem direto da internet. O Caddy acrescenta o cabeçalho automaticamente; no Nginx, use `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` (o exemplo abaixo já inclui). Sem esse cabeçalho, todos os visitantes atrás do proxy compartilham o mesmo limite.
- Pedido já confirmado (`PAID`) nunca regride de status nem perde os ingressos por oscilação da MisticPay.
- Erros internos (banco, provedor, configuração) não são devolvidos ao navegador; só mensagens de negócio aparecem para o cliente, e o restante fica no log do servidor.
- Cabeçalhos de segurança em todas as respostas (`nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS em HTTPS, `frame-ancestors` restrito ao próprio domínio e ao Lovable, e `Cache-Control: no-store` em POST).

## 3. Imagens (Lovable Assets)

Os 14 arquivos `src/assets/*.asset.json` são ponteiros para `/__l5e/assets-v1/*`, servidos publicamente pelo host de preview do Lovable. O próprio servidor Node (`src/server.ts`) encaminha esses caminhos para o host de preview, então as imagens funcionam em dev e em hospedagem própria mesmo sem proxy externo. Para melhor cache/desempenho, você pode configurar também o reverse proxy do seu servidor:

**Caddy**

```caddyfile
seu-dominio.com {
  handle_path /__l5e/assets-v1/* {
    reverse_proxy https://id-preview--62979721-b6a9-4a98-bdc3-70fed4db141e.lovable.app
  }
  reverse_proxy localhost:3000
}
```

**Nginx**

```nginx
location /__l5e/assets-v1/ {
    proxy_pass https://id-preview--62979721-b6a9-4a98-bdc3-70fed4db141e.lovable.app;
    proxy_set_header Host id-preview--62979721-b6a9-4a98-bdc3-70fed4db141e.lovable.app;
}
location / {
    proxy_pass http://localhost:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## 4. Build e execução

```bash
npm ci
NITRO_PRESET=node-server npm run build
NODE_ENV=production PORT=3000 node .output/server/index.mjs
```

> Sem `NITRO_PRESET=node-server`, o config do Lovable gera um Worker da Cloudflare (`cloudflare-module`) em vez de um servidor Node.

## 5. Dockerfile (VPS / Railway / Render)

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
ENV NITRO_PRESET=node-server
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=build /app/.output ./.output
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
```

Configure as variáveis de ambiente na plataforma (ou passe `--env-file` no Docker). Na VPS, use Caddy/Nginx na frente para HTTPS e para o proxy dos assets; em Railway/Render, aponte o domínio para o serviço e mantenha o proxy de `/__l5e/assets-v1/*` (ou troque os `url` dos `.asset.json` para a URL absoluta do host de assets).

## 6. Cloudflare Workers (hospedagem grátis)

O build já gera o formato certo para Workers. O arquivo `wrangler.jsonc` na raiz aponta o Worker
para `dist/server/index.mjs` e os arquivos estáticos para `dist/client` (o build também gera
`dist/server/wrangler.json`, que o `wrangler deploy` usa automaticamente).

### 6.1 Pré-requisitos

- Conta grátis no [Supabase](https://supabase.com) com a tabela `ticket_orders` criada (seção 1).
- Código no GitHub: conecte o projeto do Lovable a um repositório.
- Conta grátis no [Cloudflare](https://dash.cloudflare.com).

### 6.2 Criar o Worker

1. No painel da Cloudflare, abra **Compute (Workers & Pages) → Create → Import a repository** e
   escolha o repositório do projeto.
2. **Build command:** `npm run build`
3. **Deploy command:** `npx wrangler deploy`
4. Se a Cloudflare perguntar o *framework preset*, escolha **None**.
5. Confirme o deploy. O site fica em um endereço `*.workers.dev` com HTTPS grátis.

### 6.3 Variáveis e segredos

Abra o Worker em **Settings → Variables and Secrets** e cadastre:

| Nome                            | Tipo      | Valor                                        |
| ------------------------------- | --------- | -------------------------------------------- |
| `VITE_SUPABASE_URL`             | Variable  | `Project URL` do Supabase                    |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Variable  | `Publishable key` (`sb_publishable_...`)     |
| `SUPABASE_URL`                  | Secret    | `Project URL` do Supabase                    |
| `SUPABASE_PUBLISHABLE_KEY`      | Secret    | `Publishable key`                            |
| `SUPABASE_SERVICE_ROLE_KEY`     | Secret    | `Secret key` (`sb_secret_...`)               |
| `MISTICPAY_PUBLIC_KEY`          | Secret    | chave `pk_...` da MisticPay                  |
| `MISTICPAY_SECRET_KEY`          | Secret    | chave `sk_...` da MisticPay                  |

Depois de salvar, clique em **Redeploy** para o site subir já com as chaves.

As cinco chaves do tipo **Secret** são as que o pagamento usa; cadastre-as sempre como **Secret**.
O `bun.lock` e o `package-lock.json` precisam acompanhar o `package.json`: a Cloudflare instala com
`bun install --frozen-lockfile` e recusa o deploy se o `bun.lock` estiver desatualizado.

### 6.4 Testar um Pix real

Abra o endereço `*.workers.dev`, compre o item mais barato da **Loja**, pague o Pix e confirme se a
tela vira **Pagamento aprovado** e libera os ingressos em PDF.

Deixe **API → IPs autorizados** vazio no painel da MisticPay: a Cloudflare usa IPs dinâmicos, e uma
lista preenchida faz toda cobrança falhar com `401`.

### 6.5 Atualizações

Cada `git push` no repositório reconstrói e republica o Worker automaticamente.
