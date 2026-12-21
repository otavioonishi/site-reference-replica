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