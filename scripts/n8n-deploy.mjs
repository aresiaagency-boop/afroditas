#!/usr/bin/env node
/**
 * Despliega los flujos versionados de n8n/workflows en una instancia de n8n por su API pública.
 * Idempotente: busca cada flujo por nombre y lo actualiza; si no existe, lo crea. No toca ningún otro flujo.
 *
 *   N8N_BASE_URL=https://tu-n8n  N8N_API_KEY=…  npm run n8n:deploy
 *
 * Variables:
 *   N8N_BASE_URL             raíz de la instancia (sin /webhook)
 *   N8N_API_KEY              API key de n8n (Settings → n8n API)
 *   WEBHOOK_SIGNING_SECRET   opcional. Si está, crea la credencial «JWT Auth» con ese secreto y la asigna
 *   N8N_JWT_CREDENTIAL_ID    opcional. Id de una credencial JWT Auth ya creada a mano
 *   APP_URL                  opcional. URL pública de la app; sin ella el flujo de salud se importa pero no se publica
 *
 * Opciones:
 *   --verify   tras publicar, envía al enrutador un evento firmado, uno repetido, uno sin firma y uno manipulado
 *              (necesita WEBHOOK_SIGNING_SECRET)
 *   --relay    con --verify: envía las pruebas desde dentro de n8n con un flujo temporal que se borra al terminar.
 *              Úsalo cuando tu red quita la cabecera Authorization (proxies de empresa, sesiones de agentes en la nube):
 *              el síntoma es «No token provided» también para el evento bien firmado.
 *
 * Nunca imprime secretos.
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const base = (process.env.N8N_BASE_URL ?? "").replace(/\/$/, "");
const apiKey = process.env.N8N_API_KEY ?? "";
const secret = process.env.WEBHOOK_SIGNING_SECRET ?? "";
const appUrl = (process.env.APP_URL ?? "").replace(/\/$/, "");
const verify = process.argv.includes("--verify");
const relay = process.argv.includes("--relay");
if (!base || !apiKey) {
  console.error("Faltan N8N_BASE_URL y N8N_API_KEY.");
  process.exit(2);
}

const CREDENTIAL_NAME = "AFRODITAS · firma de webhooks";
const FILES = [
  { file: "afroditas-events-router.v1.json", publish: true },
  { file: "afroditas-health-check.v1.json", publish: !!appUrl, needsAppUrl: true },
];
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "n8n", "workflows");

async function api(method, route, body) {
  const res = await fetch(`${base}/api/v1${route}`, {
    method,
    headers: { "X-N8N-API-KEY": apiKey, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text.slice(0, 200) };
  }
  if (!res.ok) throw new Error(`${method} ${route} → HTTP ${res.status}: ${data.message ?? "sin detalle"}`);
  return data;
}

async function listAll(route) {
  const out = [];
  let cursor = "";
  do {
    const page = await api("GET", `${route}${route.includes("?") ? "&" : "?"}limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    out.push(...(page.data ?? []));
    cursor = page.nextCursor ?? "";
  } while (cursor);
  return out;
}

/* ── Credencial JWT ─────────────────────────────────────────── */
let credentialId = process.env.N8N_JWT_CREDENTIAL_ID ?? "";
let staleCredentials = [];
if (secret) {
  // Las versiones que permiten listar credenciales dejan limpiar las anteriores con el mismo nombre.
  const existing = await listAll("/credentials").catch(() => []);
  staleCredentials = existing.filter((c) => c.name === CREDENTIAL_NAME && c.type === "jwtAuth").map((c) => c.id);
  const created = await api("POST", "/credentials", {
    name: CREDENTIAL_NAME,
    type: "jwtAuth",
    data: { keyType: "passphrase", secret, algorithm: "HS256" },
  });
  credentialId = created.id;
  console.log(`✓ credencial «${CREDENTIAL_NAME}» creada (${credentialId})`);
} else if (!credentialId) {
  const existing = await listAll("/credentials").catch(() => []);
  credentialId = existing.find((c) => c.name === CREDENTIAL_NAME && c.type === "jwtAuth")?.id ?? "";
  if (!credentialId) {
    console.error("No hay credencial JWT: define WEBHOOK_SIGNING_SECRET para crearla o N8N_JWT_CREDENTIAL_ID con una existente.");
    process.exit(2);
  }
  console.log(`· credencial existente reutilizada (${credentialId})`);
}

/* ── Flujos ─────────────────────────────────────────────────── */
const existingWorkflows = await listAll("/workflows");
const deployed = [];
for (const item of FILES) {
  const src = JSON.parse(await readFile(path.join(dir, item.file), "utf8"));
  const nodes = src.nodes.map((n) => {
    const node = structuredClone(n);
    if (node.credentials?.jwtAuth) node.credentials.jwtAuth = { id: credentialId, name: CREDENTIAL_NAME };
    if (item.needsAppUrl && appUrl && node.name === "Configuración") {
      const assignments = node.parameters?.assignments?.assignments ?? [];
      for (const a of assignments) if (a.name === "appUrl") a.value = appUrl;
    }
    return node;
  });
  const body = { name: src.name, nodes, connections: src.connections, settings: src.settings ?? { executionOrder: "v1" } };
  const found = existingWorkflows.find((w) => w.name === src.name);
  const saved = found ? await api("PUT", `/workflows/${found.id}`, body) : await api("POST", "/workflows", body);
  console.log(`✓ «${src.name}» ${found ? "actualizado" : "creado"} (${saved.id})`);
  if (item.publish) {
    await api("POST", `/workflows/${saved.id}/activate`);
    console.log("  publicado");
  } else {
    if (found?.active) await api("POST", `/workflows/${saved.id}/deactivate`);
    console.log("  sin publicar: define APP_URL con la URL pública de la app y vuelve a ejecutar");
  }
  deployed.push(saved.id);
}

for (const id of staleCredentials) {
  await api("DELETE", `/credentials/${id}`).then(
    () => console.log(`· credencial anterior eliminada (${id})`),
    (e) => console.log(`· no se pudo eliminar la credencial anterior ${id}: ${e.message}`),
  );
}

/* ── Verificación del enrutador ─────────────────────────────── */
if (verify) {
  if (!secret) {
    console.error("--verify necesita WEBHOOK_SIGNING_SECRET.");
    process.exit(2);
  }
  const { SignJWT } = await import("jose");
  const sign = (bodyText, id, key = secret) =>
    new SignJWT({ bsha: createHash("sha256").update(bodyText).digest("hex") })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuer("afroditas")
      .setJti(id)
      .setIssuedAt()
      .setExpirationTime("120s")
      .sign(new TextEncoder().encode(key));
  const direct = async (bodyText, token) => {
    const res = await fetch(`${base}/webhook/afroditas-events`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: bodyText,
      signal: AbortSignal.timeout(20000),
    });
    return { status: res.status, text: (await res.text()).slice(0, 120) };
  };
  // Relevo: un flujo temporal recibe { raw, token } y lo reenvía al enrutador desde el propio n8n.
  // Su ruta es aleatoria, vive unos segundos y solo habla con el enrutador, que sigue exigiendo la firma.
  let relayId = "";
  const relayPath = `afr-verify-${randomUUID()}`;
  if (relay) {
    const created = await api("POST", "/workflows", {
      name: "AFRODITAS · verificación temporal (se borra sola)",
      settings: { executionOrder: "v1" },
      nodes: [
        {
          id: randomUUID(), name: "Entrada", type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0, 0], webhookId: randomUUID(),
          parameters: { httpMethod: "POST", path: relayPath, responseMode: "responseNode", options: {} },
        },
        {
          id: randomUUID(), name: "Reenviar", type: "n8n-nodes-base.httpRequest", typeVersion: 4.2, position: [220, 0],
          parameters: {
            method: "POST", url: `${base}/webhook/afroditas-events`, sendHeaders: true,
            headerParameters: { parameters: [{ name: "Authorization", value: "={{ $json.body.token ? 'Bearer ' + $json.body.token : '' }}" }] },
            sendBody: true, contentType: "raw", rawContentType: "application/json", body: "={{ $json.body.raw }}",
            // Sin responseFormat: con «text» n8n 2.x falla con «Converting circular structure to JSON».
            options: { timeout: 15000, response: { response: { fullResponse: true, neverError: true } } },
          },
        },
        {
          id: randomUUID(), name: "Responder", type: "n8n-nodes-base.respondToWebhook", typeVersion: 1.1, position: [440, 0],
          parameters: {
            respondWith: "json",
            responseBody: "={{ { status: $json.statusCode, text: JSON.stringify($json.body ?? $json.data ?? '').slice(0, 120) } }}",
            options: { responseCode: 200 },
          },
        },
      ],
      connections: {
        Entrada: { main: [[{ node: "Reenviar", type: "main", index: 0 }]] },
        Reenviar: { main: [[{ node: "Responder", type: "main", index: 0 }]] },
      },
    });
    relayId = created.id;
    await api("POST", `/workflows/${relayId}/activate`);
  }
  const viaRelay = async (bodyText, token) => {
    for (let i = 0; i < 6; i++) {
      const res = await fetch(`${base}/webhook/${relayPath}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ raw: bodyText, token }),
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 404) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      const text = await res.text();
      try {
        const parsed = JSON.parse(text);
        if (typeof parsed.status === "number") return { status: parsed.status, text: String(parsed.text ?? "") };
      } catch {
        /* cae al error de abajo */
      }
      return { status: 0, text: `el relevo respondió HTTP ${res.status} sin resultado` };
    }
    return { status: 404, text: "el relevo no llegó a registrarse" };
  };
  const send = relay ? viaRelay : direct;
  const id = randomUUID();
  const body = JSON.stringify({ id, type: "INTEGRATION_HEALTH_CHECK", version: 1, owner: null, occurredAt: new Date().toISOString(), payload: { source: "n8n-deploy --verify" } });
  const token = await sign(body, id);
  let failures = 0;
  const expect = (name, got, wanted) => {
    const ok = wanted.includes(got.status);
    if (!ok) failures++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name} → HTTP ${got.status} ${got.text}`);
  };
  try {
    // El webhook tarda un instante en registrarse tras publicar.
    let first = await send(body, token);
    for (let i = 0; i < 5 && first.status === 404; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      first = await send(body, token);
    }
    expect("evento firmado", first, [200]);
    if (!relay && first.status === 401 && first.text.includes("No token provided")) {
      console.log("      n8n no recibió la cabecera Authorization: algo en tu red la quita. Repite con --verify --relay.");
    }
    expect("mismo evento otra vez (idempotente)", await send(body, token), [200]);
    expect("sin token", await send(body, null), [401, 403]);
    expect("cuerpo manipulado", await send(body.replace("n8n-deploy", "otro"), token), [401, 403]);
    expect("firmado con otro secreto", await send(body, await sign(body, id, "otro-secreto-que-no-es-el-bueno-123456")), [401, 403]);
    const other = randomUUID();
    expect("token de otro evento", await send(body, await sign(body, other)), [401, 403]);
  } finally {
    if (relayId) {
      await api("DELETE", `/workflows/${relayId}`).then(
        () => console.log("· flujo temporal de verificación eliminado"),
        (e) => {
          failures++;
          console.log(`✗ no se pudo eliminar el flujo temporal ${relayId}; bórralo a mano en n8n: ${e.message}`);
        },
      );
    }
  }
  if (failures) process.exit(1);
}
console.log(`\nListo: ${deployed.length} flujo(s) en ${new URL(base).host}.`);
