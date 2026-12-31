import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

if (existsSync(".env")) {
  try {
    loadEnvFile(".env");
  } catch {
    // .env ilegível ou ausente: segue com as variáveis já definidas no ambiente.
  }
}

const results = [];
const pass = (name, detail) => results.push({ level: "ok", ok: true, name, detail });
const warn = (name, detail) => results.push({ level: "warn", ok: true, name, detail });
const fail = (name, detail) => results.push({ level: "fail", ok: false, name, detail });
const env = (name) => process.env[name]?.trim() ?? "";

function validateSupabaseUrl(value) {
  if (!value) return "ausente";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return "precisa começar com https://";
    return null;
  } catch {
    return "não é uma URL válida";
  }
}

function validateServiceKey(value) {
  if (!value) return "ausente";
  if (value.startsWith("sb_publishable_"))
    return "é a chave pública; use a chave secreta do servidor";
  if (value.startsWith("sb_secret_")) return null;
  const parts = value.split(".");
  if (parts.length !== 3)
    return "formato não reconhecido (esperado sb_secret_... ou chave service_role)";
  try {
    const payload = JSON.parse(
      Buffer.from(parts[1].replaceAll("-", "+").replaceAll("_", "/"), "base64").toString("utf8"),
    );
    if (payload.role !== "service_role")
      return `a chave tem papel "${payload.role ?? "desconhecido"}", esperado service_role`;
    return null;
  } catch {
    return "não foi possível ler a chave informada";
  }
}

const publicKey = env("MISTICPAY_PUBLIC_KEY");
const secretKey = env("MISTICPAY_SECRET_KEY");
const supabaseUrl = env("SUPABASE_URL");
const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");

let misticReady = true;
if (!publicKey) {
  fail("MISTICPAY_PUBLIC_KEY", "ausente");
  misticReady = false;
} else if (!publicKey.startsWith("pk_")) {
  fail("MISTICPAY_PUBLIC_KEY", "presente, mas não começa com pk_");
  misticReady = false;
} else {
  pass("MISTICPAY_PUBLIC_KEY", "presente no formato pk_...");
}

if (!secretKey) {
  fail("MISTICPAY_SECRET_KEY", "ausente");
  misticReady = false;
} else if (!secretKey.startsWith("sk_")) {
  fail("MISTICPAY_SECRET_KEY", "presente, mas não começa com sk_");
  misticReady = false;
} else {
  pass("MISTICPAY_SECRET_KEY", "presente no formato sk_...");
}

let supabaseReady = true;
const urlProblem = validateSupabaseUrl(supabaseUrl);
if (urlProblem) {
  fail("SUPABASE_URL", urlProblem);
  supabaseReady = false;
} else {
  pass("SUPABASE_URL", "presente e válida");
}

const keyProblem = validateServiceKey(serviceKey);
if (keyProblem) {
  fail("SUPABASE_SERVICE_ROLE_KEY", keyProblem);
  supabaseReady = false;
} else {
  pass("SUPABASE_SERVICE_ROLE_KEY", "presente e adequada para o servidor");
}

for (const name of ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"]) {
  if (env(name)) pass(name, "presente");
  else warn(name, "ausente — necessária no build do site");
}

async function checkSupabase() {
  const headers = { apikey: serviceKey, Accept: "application/json" };
  const isNewKey = serviceKey.startsWith("sb_secret_") || serviceKey.startsWith("sb_publishable_");
  if (!isNewKey) headers.Authorization = `Bearer ${serviceKey}`;
  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/ticket_orders?select=id&limit=1`,
      {
        headers,
        signal: AbortSignal.timeout(10000),
      },
    );
    const body = await response.text();
    if (response.ok) {
      pass("Tabela ticket_orders", "acessível pelo servidor no Supabase");
    } else if (response.status === 404 || body.includes("PGRST205") || body.includes("42P01")) {
      fail("Tabela ticket_orders", "não existe neste projeto; rode o SQL do DEPLOY.md");
    } else if (response.status === 401 || response.status === 403) {
      fail(
        "Tabela ticket_orders",
        `acesso recusado pelo Supabase (HTTP ${response.status}); confira a chave secreta`,
      );
    } else {
      fail("Tabela ticket_orders", `o Supabase respondeu HTTP ${response.status}`);
    }
  } catch {
    fail(
      "Tabela ticket_orders",
      "não foi possível conectar ao Supabase; confira SUPABASE_URL e a rede",
    );
  }
}

async function checkMisticPay() {
  const auth = Buffer.from(`${publicKey}:${secretKey}`).toString("base64");
  try {
    // Consulta uma transação inexistente: valida a autenticação sem criar cobrança.
    const response = await fetch("https://api.misticpay.com/api/transactions/check", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({ transactionId: "00000000-0000-4000-8000-000000000000" }),
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401) {
      fail("Credenciais MisticPay", "recusadas (HTTP 401); confira as chaves pk_/sk_");
    } else if (response.status === 403) {
      fail("Credenciais MisticPay", "chave sem permissão de consulta (HTTP 403)");
    } else if (response.ok || [400, 404, 422].includes(response.status)) {
      pass(
        "Credenciais MisticPay",
        `aceitas pela API (HTTP ${response.status} na consulta de teste)`,
      );
    } else if (response.status >= 500) {
      fail("Credenciais MisticPay", `API indisponível no momento (HTTP ${response.status})`);
    } else {
      warn(
        "Credenciais MisticPay",
        `resposta inesperada da API (HTTP ${response.status}); confira as chaves no painel`,
      );
    }
  } catch {
    fail("Credenciais MisticPay", "não foi possível conectar à API; confira a conexão do servidor");
  }
}

if (supabaseReady) await checkSupabase();
if (misticReady) await checkMisticPay();

const icon = { ok: "OK", warn: "AVISO", fail: "FALHA" };
console.log("Diagnóstico de pagamento — Bloco do Gorila\n");
for (const result of results) {
  console.log(`[${icon[result.level]}] ${result.name}: ${result.detail}`);
}
const failures = results.filter((result) => !result.ok).length;
if (failures > 0) {
  console.log(`\n${failures} verificação(ões) falharam. Corrija antes de publicar.`);
  process.exit(1);
}
console.log("\nConfiguração pronta. Faça um teste real de Pix depois de publicar.");
