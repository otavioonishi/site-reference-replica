<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Project rules

- Keep the promotional entry in src/routes/index.tsx and the Yolo event page in src/routes/ingressos.tsx, with styling tokens in src/styles.css, so entry links lead to the existing ticket flow.
- Store uploaded event artwork and cropped artist portraits as Lovable Assets pointers, not repository binaries.
- Keep ticket selection in src/components/ticket-picker.tsx and cent-based total calculations in src/lib/ticket-selection.ts; include each confirmed fee in the total and do not enable real checkout without its destination.
- Keep MisticPay calls server-only with `pk_`/`sk_` credentials from server Secrets; validate catalog quantities, abadá sizes and totals, store guest orders in Lovable Cloud with no public table access, and require a per-order capability before checking payment. Only test-mode, amount-matched payments may be confirmed until live activation is explicitly requested.
- Keep the Cloudflare Workers deploy config in wrangler.jsonc pointing at the Nitro cloudflare output (dist/server/index.mjs plus dist/client assets, via the generated dist/server/wrangler.json) so the free Workers deploy matches the build; keep bun.lock and package-lock.json in sync with package.json because Workers Builds installs with a frozen lockfile.
