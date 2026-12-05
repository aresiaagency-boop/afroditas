import { beforeAll, describe, expect, it } from "vitest";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, uid } from "@/lib/db/seed";
import { getConversation, openConversation, sendMessage } from "@/lib/repos/messaging";
import { canViewPost, getFeed, getProfileByAlias, searchProfessionals } from "@/lib/repos/social";
import { getLiveSnapshot } from "@/lib/repos/studio";

// Sin DATABASE_URL: PostgreSQL embebido (PGlite) con las migraciones reales y los datos de simulación.
const member = { id: DEMO.member, role: "member" };

beforeAll(async () => {
  const db = await getDb();
  expect(db.driver).toBe("pglite-simulation");
});

describe("feed con cursor", () => {
  it("recorre todas las publicaciones sin repetir ni saltarse ninguna, en orden", async () => {
    const total = (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM posts WHERE status = 'published' AND kind IN ('photo','reel')`))!.n;
    const seen: string[] = [];
    const times: number[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const page = await getFeed(member, cursor, 7);
      expect(page.posts.length).toBeLessThanOrEqual(7);
      for (const p of page.posts) {
        seen.push(p.id);
        times.push(Date.parse(p.createdAt));
      }
      cursor = page.nextCursor;
      pages++;
    } while (cursor && pages < 50);
    expect(seen.length).toBe(total);
    expect(new Set(seen).size).toBe(total);
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it("ignora un cursor manipulado en vez de fallar", async () => {
    const page = await getFeed(member, "basura", 5);
    expect(page.posts.length).toBe(5);
  });
});

describe("visibilidad verificada en servidor", () => {
  it("no entrega medio ni texto del contenido restringido", async () => {
    const page = await getFeed(member, null, 24);
    const locked = page.posts.filter((p) => !p.unlocked);
    expect(locked.length).toBeGreaterThan(0);
    for (const p of locked) {
      expect(p.mediaSeed).toBe("locked");
      expect(p.caption).toBe("");
      expect(await canViewPost(p.id, member)).toBe(false);
    }
  });

  it("el contenido de suscriptores se abre solo con suscripción activa", async () => {
    const post = await q1<{ id: string; author_id: string }>(`SELECT id, author_id FROM posts WHERE visibility = 'subscribers' AND author_id = $1::uuid LIMIT 1`, [uid(14)]);
    expect(post).toBeDefined();
    expect(await canViewPost(post!.id, member)).toBe(false);
    await q(`INSERT INTO subscriptions (member_id, pro_id) VALUES ($1::uuid, $2::uuid)`, [member.id, post!.author_id]);
    expect(await canViewPost(post!.id, member)).toBe(true);
    await q(`DELETE FROM subscriptions WHERE member_id = $1::uuid AND pro_id = $2::uuid`, [member.id, post!.author_id]);
  });

  it("un bloqueo oculta perfil y publicaciones en ambos sentidos", async () => {
    await q(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid)`, [uid(17), member.id]);
    expect(await getProfileByAlias("babel.rosa", member.id)).toBeNull();
    const page = await getFeed(member, null, 24);
    expect(page.posts.some((p) => p.author.alias === "babel.rosa")).toBe(false);
    expect(await openConversation(member.id, "babel.rosa")).toBeNull();
    await q(`DELETE FROM blocks WHERE blocker_id = $1::uuid`, [uid(17)]);
  });
});

describe("mensajería (anti-IDOR)", () => {
  it("solo los participantes leen o escriben en una conversación", async () => {
    const convId = uid(4001); // Valeria ↔ Leo
    expect(await getConversation(convId, DEMO.pro)).not.toBeNull();
    expect(await getConversation(convId, DEMO.member)).toBeNull();
    expect(await sendMessage(convId, DEMO.member, "intruso")).toBe(false);
    expect(await sendMessage(convId, uid(51), "Hola de nuevo")).toBe(true);
  });
});

describe("búsqueda", () => {
  it("filtra por ciudad, etiqueta y disponibilidad", async () => {
    expect((await searchProfessionals(member.id, { q: "madrid" })).map((p) => p.alias)).toEqual(["valeria.noir"]);
    expect((await searchProfessionals(member.id, { q: "masaje" })).length).toBe(2);
    const now = await searchProfessionals(member.id, { availableNow: true });
    expect(now.length).toBeGreaterThan(0);
    expect(now.every((p) => p.availableNow)).toBe(true);
    expect(await searchProfessionals(member.id, { q: "%" })).toEqual([]);
  });
});

describe("Panel de control de Diosas", () => {
  it("la instantánea cuadra con los datos", async () => {
    const snap = await getLiveSnapshot(DEMO.pro);
    expect(snap.contacts.total).toBeGreaterThanOrEqual(5);
    expect(snap.messages.threads.length).toBeGreaterThan(0);
    expect(snap.earnings.daily).toHaveLength(14);
    const month = (await q1<{ n: number }>(`SELECT coalesce(sum(amount_cents),0)::int AS n FROM earnings WHERE pro_id = $1::uuid AND occurred_at > now() - interval '30 days'`, [DEMO.pro]))!.n;
    expect(snap.earnings.monthCents).toBe(month);
    expect(snap.earnings.bySource.reduce((a, s) => a + s.cents, 0)).toBe(month);
    expect(snap.agenda.every((a) => ["pending", "confirmed"].includes(a.status))).toBe(true);
  });
});
