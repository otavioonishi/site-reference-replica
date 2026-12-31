// Sobe a versão de produção local com as variáveis do .env (não versionado).
// Uso: NITRO_PRESET=node-server npm run build && npm run serve:local
import { readFileSync } from "node:fs";

try {
  const content = readFileSync(new URL("../.env", import.meta.url), "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
} catch {
  // Sem .env, as variáveis já definidas no ambiente são usadas.
}

process.env.HOST ??= "127.0.0.1";
process.env.PORT ??= "3000";

await import("../.output/server/index.mjs");
