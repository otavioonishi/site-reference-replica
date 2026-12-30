# Hospedagem própria

O app precisa de **runtime Node** (não é site estático): as server functions falam com a MisticPay e com o Supabase no servidor.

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

| Variável | Onde é usada |
| --- | --- |
| `VITE_SUPABASE_URL` | browser (build) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | browser (build) |
| `SUPABASE_URL` | servidor |
| `SUPABASE_PUBLISHABLE_KEY` | servidor |
| `SUPABASE_SERVICE_ROLE_KEY` | servidor — use a `sb_secret_...` |
| `MISTICPAY_PUBLIC_KEY` | servidor — `pk_...` |
| `MISTICPAY_SECRET_KEY` | servidor — `sk_...` |
| `PORT` | porta HTTP do servidor (padrão `3000`) |

As variáveis `VITE_*` são embutidas no bundle no `npm run build`; as demais devem existir no processo do servidor em produção. Nunca coloque segredos em arquivos versionados.

## 3. Imagens (Lovable Assets)

Os 14 arquivos `src/assets/*.asset.json` são ponteiros para `/__l5e/assets-v1/*`, servidos publicamente pelo host de preview do Lovable. Sem alterar esses ponteiros nem guardar binários no repositório, configure o reverse proxy do seu servidor:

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
