import { beforeAll, describe, expect, it } from "vitest";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO } from "@/lib/db/seed";
import { signPayload as appSign, verifySignature } from "@/lib/security/hmac";
import { verifyWebhookJwt } from "@/lib/security/webhook-jwt";
import { MAX_ATTEMPTS, backoffSeconds, mapProviderStatus, pollMediaJobs, retryOutbox, signPayload, signWebhookJwt } from "../worker/jobs.mjs";

// El worker corre en EasyPanel contra PostgreSQL real; aquí se prueba su lógica
// contra el mismo esquema en PGlite y con la red sustituida por dobles.
const SECRET = "secreto-de-prueba";
const db = { query: (sql: string, params?: unknown[]) => q(sql, params) };
const ok = () => Promise.resolve(new Response("{}", { status: 200 }));

async function staleEvent(status: "failed" | "pending", attempts = 1) {
  const row = await q1<{ id: string }>(
    `INSERT INTO events_outbox (type, version, owner_id, payload, status, attempts, created_at, next_attempt_at)
     VALUES ('CONTENT_APPROVED', 1, $1::uuid, '{"postId":"p-1"}'::jsonb, $2, $3::int, now() - interval '5 minutes', now() - interval '1 minute') RETURNING id`,
    [DEMO.pro, status, attempts],
  );
  return row!.id;
}
const statusOf = (id: string) => q1<{ status: string; attempts: number; last_error: string | null; waits: boolean }>(
  `SELECT status, attempts, last_error, next_attempt_at > now() AS waits FROM events_outbox WHERE id = $1::uuid`, [id]);

beforeAll(async () => {
  await getDb();
  // Deja el outbox sin trabajo previo para que cada caso cuente solo lo suyo.
  await q(`UPDATE events_outbox SET status = 'simulated' WHERE status IN ('pending','failed')`);
});

describe("firma del worker", () => {
  it("es idéntica a la de la app y la app la acepta", () => {
    const body = JSON.stringify({ id: "e1", type: "CONTENT_APPROVED" });
    expect(signPayload(body, SECRET, 1_800_000_000)).toBe(appSign(body, SECRET, 1_800_000_000));
    expect(verifySignature(body, signPayload(body, SECRET), SECRET).ok).toBe(true);
  });

  it("su JWT lo acepta la app y queda ligado al cuerpo y al evento", async () => {
    const body = JSON.stringify({ id: "e1", type: "CONTENT_APPROVED" });
    const token = signWebhookJwt(body, SECRET, "e1");
    expect(await verifyWebhookJwt(token, body, SECRET)).toEqual({ ok: true, jti: "e1" });
    expect(await verifyWebhookJwt(token, body + " ", SECRET)).toEqual({ ok: false, reason: "mismatch" });
  });
});

describe("reintento del outbox", () => {
  it("no hace nada sin URL de n8n o sin secreto", async () => {
    const id = await staleEvent("failed");
    expect(await retryOutbox({ db, fetchImpl: ok, secret: SECRET })).toEqual({ delivered: 0, failed: 0, dead: 0 });
    expect((await statusOf(id))!.status).toBe("failed");
    await q(`UPDATE events_outbox SET status = 'simulated' WHERE id = $1::uuid`, [id]);
  });

  it("entrega un evento fallido con sobre y firma verificables", async () => {
    const id = await staleEvent("failed");
    const calls: Array<{ url: string; body: string; sig: string | null; bearer: string }> = [];
    const res = await retryOutbox({
      db, secret: SECRET, n8nBaseUrl: "https://n8n.invalid/webhook/",
      fetchImpl: async (url, init) => {
        const headers = new Headers(init?.headers);
        calls.push({ url, body: String(init?.body), sig: headers.get("x-afroditas-signature"), bearer: (headers.get("authorization") ?? "").replace("Bearer ", "") });
        return new Response("{}", { status: 200 });
      },
    });
    expect(res).toEqual({ delivered: 1, failed: 0, dead: 0 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://n8n.invalid/webhook/afroditas-events");
    expect(verifySignature(calls[0]!.body, calls[0]!.sig, SECRET).ok).toBe(true);
    expect(await verifyWebhookJwt(calls[0]!.bearer, calls[0]!.body, SECRET)).toEqual({ ok: true, jti: id });
    const sent = JSON.parse(calls[0]!.body);
    expect(sent).toMatchObject({ id, type: "CONTENT_APPROVED", version: 1, owner: DEMO.pro, payload: { postId: "p-1" } });
    expect(Number.isNaN(Date.parse(sent.occurredAt))).toBe(false);
    expect(await statusOf(id)).toMatchObject({ status: "delivered", attempts: 2, last_error: null });
  });

  it("recoge eventos que quedaron `pending` por una caída", async () => {
    const id = await staleEvent("pending", 0);
    expect((await retryOutbox({ db, secret: SECRET, n8nBaseUrl: "https://n8n.invalid/webhook", fetchImpl: ok })).delivered).toBe(1);
    expect((await statusOf(id))!.status).toBe("delivered");
  });

  it("ante un fallo aplaza el siguiente intento y guarda el error", async () => {
    const id = await staleEvent("failed", 2);
    const res = await retryOutbox({ db, secret: SECRET, n8nBaseUrl: "https://n8n.invalid/webhook", fetchImpl: async () => new Response("no", { status: 502 }) });
    expect(res).toEqual({ delivered: 0, failed: 1, dead: 0 });
    expect(await statusOf(id)).toMatchObject({ status: "failed", attempts: 3, last_error: "HTTP 502", waits: true });
    // Aplazado: una segunda pasada inmediata no lo toca.
    expect((await retryOutbox({ db, secret: SECRET, n8nBaseUrl: "https://n8n.invalid/webhook", fetchImpl: ok })).delivered).toBe(0);
    await q(`UPDATE events_outbox SET status = 'simulated' WHERE id = $1::uuid`, [id]);
  });

  it("aparta el evento como `dead` al agotar los intentos", async () => {
    const id = await staleEvent("failed", MAX_ATTEMPTS - 1);
    const res = await retryOutbox({ db, secret: SECRET, n8nBaseUrl: "https://n8n.invalid/webhook", fetchImpl: async () => { throw new Error("ECONNREFUSED"); } });
    expect(res.dead).toBe(1);
    expect(await statusOf(id)).toMatchObject({ status: "dead", attempts: MAX_ATTEMPTS, last_error: "ECONNREFUSED" });
  });

  it("la espera crece y tiene tope", () => {
    expect([1, 2, 3, 4].map(backoffSeconds)).toEqual([30, 60, 120, 240]);
    expect(backoffSeconds(30)).toBe(3600);
  });
});

describe("cierre de trabajos de Higgsfield", () => {
  const newJob = async (requestId: string | null, minutesAgo = 1) =>
    (await q1<{ id: string }>(
      `INSERT INTO media_jobs (owner_id, kind, prompt, provider, provider_request_id, status, created_at)
       VALUES ($1::uuid, 'image', 'Seda roja sobre mármol', 'higgsfield', $2, 'running', now() - make_interval(mins => $3::int)) RETURNING id`,
      [DEMO.pro, requestId, minutesAgo],
    ))!.id;
  const job = (id: string) => q1<{ status: string; result_url: string | null; error: string | null }>(`SELECT status, result_url, error FROM media_jobs WHERE id = $1::uuid`, [id]);
  const provider = (byRequest: Record<string, unknown>) => async (url: string, init?: RequestInit) => {
    expect(new Headers(init?.headers).get("authorization")).toBe("Key k-test");
    const id = decodeURIComponent(url.split("/requests/")[1]!.replace("/status", ""));
    return Response.json(byRequest[id] ?? { status: "in_progress" });
  };

  it("traduce los estados del proveedor", () => {
    expect(["completed", "failed", "nsfw", "canceled", "queued", "in_progress", undefined].map(mapProviderStatus)).toEqual([
      "completed", "failed", "rejected", "canceled", "queued", "running", "running",
    ]);
  });

  it("completa, rechaza y deja en curso según responda el proveedor", async () => {
    const done = await newJob("req-done");
    const nsfw = await newJob("req-nsfw");
    const busy = await newJob("req-busy");
    const insecure = await newJob("req-http");
    const res = await pollMediaJobs({
      db, apiKey: "k-test", baseUrl: "https://api.invalid",
      fetchImpl: provider({
        "req-done": { status: "completed", images: [{ url: "https://cdn.invalid/a.png" }] },
        "req-nsfw": { status: "nsfw" },
        "req-http": { status: "completed", video: { url: "http://cdn.invalid/a.mp4" } },
      }),
    });
    expect(res).toEqual({ completed: 2, rejected: 1, failed: 0, expired: 0 });
    expect(await job(done)).toMatchObject({ status: "completed", result_url: "https://cdn.invalid/a.png" });
    expect(await job(nsfw)).toMatchObject({ status: "rejected", result_url: null });
    expect((await job(busy))!.status).toBe("running");
    // Una URL que no es https no se guarda.
    expect(await job(insecure)).toMatchObject({ status: "completed", result_url: null });
    const event = await q1(`SELECT 1 AS ok FROM events_outbox WHERE type = 'MEDIA_GENERATION_COMPLETED' AND status = 'pending' AND payload->>'jobId' = $1`, [done]);
    expect(event).toBeTruthy();
    await q(`UPDATE media_jobs SET status = 'canceled' WHERE id = $1::uuid`, [busy]);
  });

  it("da por fallido un trabajo que lleva demasiado tiempo abierto", async () => {
    const old = await newJob("req-old", 120);
    const res = await pollMediaJobs({ db, fetchImpl: ok });
    expect(res.expired).toBe(1);
    expect(await job(old)).toMatchObject({ status: "failed", error: "Tiempo de espera agotado" });
  });
});
