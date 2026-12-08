import { existsSync, readFileSync, statSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { can } from "@/lib/auth/rbac";
import { getDb, q, q1 } from "@/lib/db";
import { EXPLICIT_CAPTIONS, MEMBER_NOTES, PERSONAS } from "@/lib/db/personas";
import { DEMO, uid } from "@/lib/db/seed";
import { inPersonError } from "@/lib/finance/inperson";
import { getPlanKind, MAX_PRICE_CENTS, MIN_PRICE_CENTS } from "@/lib/finance/services";
import { getRedside } from "@/lib/redside/catalog";
import { MIN_REDSIDE, MIN_STORY_CHARS, PATH_LEVELS, PORTAL_COMMISSION_CENTS, pathSteps, portalPath, type PathFacts } from "@/lib/redside/path";
import { getOwnProfile, portalPathFacts, saveOwnProfile } from "@/lib/repos/profile";
import { demoMedia, getPostsByAuthor, getProfileByAlias } from "@/lib/repos/social";
import { screenText } from "@/lib/security/safety";

const valeria = DEMO.pro;
const adrian = DEMO.member;
const nothing: PathFacts = { verified: false, storyChars: 0, inPortal: false, redside: 0, convention: false, pieces: 0, plans: 0, portalReferrals: 0 };
const all: PathFacts = { verified: true, storyChars: 600, inPortal: true, redside: 9, convention: true, pieces: 2, plans: 2, portalReferrals: 1 };

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("Las Amantes de la demostración: personajes inventados y adultos", () => {
  it("son ocho, cada una con su frase, su presentación, su historia, tres rasgos y cinco publicaciones", () => {
    expect(PERSONAS).toHaveLength(8);
    expect(new Set(PERSONAS.map((p) => p.alias)).size).toBe(8);
    for (const p of PERSONAS) {
      expect(p.age, p.alias).toBeGreaterThanOrEqual(21);
      expect(p.motto.length, p.alias).toBeGreaterThan(8);
      expect(p.motto.length, p.alias).toBeLessThanOrEqual(120);
      expect(p.bio.length, p.alias).toBeLessThanOrEqual(280);
      expect(p.story.length, p.alias).toBeGreaterThanOrEqual(MIN_STORY_CHARS * 2);
      expect(p.story.length, p.alias).toBeLessThanOrEqual(2000);
      expect(p.story, p.alias).toContain(`Tengo ${p.age} años`);
      expect(p.traits, p.alias).toHaveLength(3);
      expect(p.posts.length, p.alias).toBe(5);
      expect(p.portal.length, p.alias).toBeGreaterThan(40);
    }
    // Voces distintas: ninguna frase ni publicación se repite entre ellas.
    const lines = PERSONAS.flatMap((p) => [p.motto, ...p.posts]);
    expect(new Set(lines).size).toBe(lines.length);
  });

  it("todo lo que dicen pasa el filtro de la casa, y nada habla de la infancia de nadie", () => {
    for (const p of PERSONAS) {
      for (const text of [p.motto, p.bio, p.story, p.portal, p.hook, p.paid, EXPLICIT_CAPTIONS[p.slug]!, ...p.traits, ...p.posts, ...p.plans.flatMap((x) => [x.title, x.description]), ...p.pieces.flatMap((x) => [x.title, x.persona])]) {
        expect(screenText(text).allowed, `${p.alias}: ${text.slice(0, 60)}`).toBe(true);
        expect(text, p.alias).not.toMatch(/niñ[ao]|adolescen|colegial|de pequeña|menor de|inhackeable/i);
      }
    }
    for (const m of MEMBER_NOTES) expect(screenText(m.about).allowed, m.alias).toBe(true);
  });

  it("sus planes de placer son a distancia, de un tipo del catálogo y a un precio admitido", () => {
    const plans = PERSONAS.flatMap((p) => p.plans.map((x) => ({ ...x, alias: p.alias })));
    expect(plans.length).toBeGreaterThanOrEqual(6);
    for (const x of plans) {
      expect(getPlanKind(x.kind), `${x.alias}: ${x.kind}`).toBeDefined();
      expect(inPersonError(`${x.title} ${x.description}`), `${x.alias}: ${x.title}`).toBeNull();
      expect(x.priceCents).toBeGreaterThanOrEqual(MIN_PRICE_CENTS);
      expect(x.priceCents).toBeLessThanOrEqual(MAX_PRICE_CENTS);
    }
    for (const p of PERSONAS) expect(new Set(p.plans.map((x) => x.kind)).size, p.alias).toBe(p.plans.length);
  });

  it("sus Redside existen en el catálogo, y cada pieza es de una práctica que ella ha elegido", () => {
    for (const p of PERSONAS) {
      if (!Array.isArray(p.redside)) {
        // Sin cruzar la puerta (o con lo que ya trae la demostración) no se inventan piezas aquí.
        expect(p.pieces, p.alias).toHaveLength(0);
        continue;
      }
      expect(new Set(p.redside).size, p.alias).toBe(p.redside.length);
      for (const id of p.redside) expect(getRedside(id), `${p.alias}: ${id}`).toBeDefined();
      for (const x of p.pieces) expect(p.redside, `${p.alias}: ${x.title}`).toContain(x.practiceId);
      // Sin convenio no hay piezas.
      if (!p.convention) expect(p.pieces, p.alias).toHaveLength(0);
    }
  });

  it("se cargan en la demostración con su voz: perfil, publicaciones, Redside, convenio, piezas y planes", async () => {
    for (const p of PERSONAS) {
      const row = (await q1<{ bio: string; motto: string; story: string }>(`SELECT bio, motto, story FROM profiles WHERE alias = $1`, [p.alias]))!;
      expect(row, p.alias).toEqual({ bio: p.bio, motto: p.motto, story: p.story });
      const captions = (await q<{ caption: string }>(`SELECT caption FROM posts WHERE author_id = $1::uuid AND kind <> 'story'`, [uid(p.n)])).map((r) => r.caption);
      expect(captions.length, p.alias).toBeGreaterThanOrEqual(4);
      for (const c of captions) expect([...p.posts, p.hook, p.paid, EXPLICIT_CAPTIONS[p.slug]], `${p.alias}: ${c}`).toContain(c);
      if (Array.isArray(p.redside)) {
        const chosen = (await q<{ practice_id: string }>(`SELECT practice_id FROM redside_choices WHERE user_id = $1::uuid`, [uid(p.n)])).map((r) => r.practice_id).sort();
        expect(chosen, p.alias).toEqual([...p.redside].sort());
        expect((await q(`SELECT 1 FROM red_conventions WHERE pro_id = $1::uuid AND revoked_at IS NULL`, [uid(p.n)])).length, p.alias).toBe(p.convention ? 1 : 0);
        expect((await q(`SELECT 1 FROM red_media WHERE pro_id = $1::uuid`, [uid(p.n)])).length, p.alias).toBe(p.pieces.length);
      }
      for (const x of p.plans) expect((await q(`SELECT 1 FROM pleasure_plans WHERE pro_id = $1::uuid AND kind = $2 AND title = $3 AND status = 'active'`, [uid(p.n), x.kind, x.title])).length, `${p.alias}: ${x.title}`).toBe(1);
    }
  });
});

describe("Sus imágenes de ejemplo: el gancho gratis y la pieza de pago", () => {
  it("cada una tiene sus dos imágenes en la aplicación, ligeras", () => {
    for (const p of PERSONAS) {
      for (const kind of ["diosa", "reservado"]) {
        const file = new URL(`../public/demo/${p.slug}-${kind}.webp`, import.meta.url);
        expect(existsSync(file), `${p.slug}-${kind}`).toBe(true);
        expect(statSync(file).size, `${p.slug}-${kind}`).toBeLessThan(300 * 1024);
      }
    }
  });

  it("solo se sirven imágenes de ejemplo de la propia aplicación", () => {
    expect(demoMedia("/demo/valeria-diosa.webp")).toBe("/demo/valeria-diosa.webp");
    for (const bad of [null, "", "https://otro.sitio/foto.webp", "/demo/../etc/passwd", "/demo/x.svg", "//otro.sitio/demo/x.webp", "javascript:alert(1)", "/demo/Foto.webp"]) expect(demoMedia(bad), String(bad)).toBeNull();
  });

  it("el gancho lo ve cualquiera; la pieza de pago no sale del servidor para quien no está suscrito", async () => {
    const nyx = PERSONAS.find((p) => p.alias === "nyx.sirena")!;
    const hook = uid(2100 + nyx.n * 2);
    const paid = uid(2101 + nyx.n * 2);
    // Adrián está suscrito a Nyx; Mateo no.
    const forSubscriber = await getPostsByAuthor({ id: adrian, role: "member" }, uid(nyx.n));
    const forOther = await getPostsByAuthor({ id: uid(52), role: "member" }, uid(nyx.n));
    expect(forSubscriber.find((x) => x.id === hook)).toMatchObject({ unlocked: true, mediaUrl: "/demo/nyx-diosa.webp", visibility: "public" });
    expect(forSubscriber.find((x) => x.id === paid)).toMatchObject({ unlocked: true, mediaUrl: "/demo/nyx-reservado.webp", caption: nyx.paid });
    expect(forOther.find((x) => x.id === hook)).toMatchObject({ unlocked: true, mediaUrl: "/demo/nyx-diosa.webp" });
    expect(forOther.find((x) => x.id === paid)).toMatchObject({ unlocked: false, mediaUrl: null, caption: "", mediaSeed: "locked" });
  });

  it("la pantalla dice que la imagen está creada con IA", () => {
    const card = readFileSync(new URL("../src/components/social/post-card.tsx", import.meta.url), "utf8");
    expect(card).toMatch(/Imagen creada con IA/);
  });
});

describe("El camino de una Amante en El Portal Rojo", () => {
  it("son ocho pasos; lo que promete cada uno existe y ninguno habla de encuentros como premio", () => {
    const steps = pathSteps(nothing);
    expect(steps.map((s) => s.id)).toEqual(["verified", "story", "door", "redside", "convention", "piece", "plan", "referral"]);
    for (const s of steps) {
      expect(s.done).toBe(false);
      expect(screenText(`${s.title} ${s.how} ${s.why}`).allowed, s.id).toBe(true);
      expect(`${s.how} ${s.why}`, s.id).not.toMatch(/por cada encuentro|más encuentros|garantiz|siempre ganar/i);
    }
    // La comisión que se anuncia es la que de verdad calcula la casa: el 10 % del paquete.
    expect(PORTAL_COMMISSION_CENTS).toBe(14_900);
    expect(steps.find((s) => s.id === "referral")!.why).toContain("149 €");
    expect(steps.find((s) => s.id === "plan")!.why).toContain("80 %");
    expect(steps.find((s) => s.id === "piece")!.why).toMatch(/Grabar no se cobra ni se paga/);
    expect(steps.find((s) => s.id === "convention")!.why).toMatch(/las retiras cuando quieras/);
  });

  it("el nivel sale de los pasos dados, y sin cruzar la puerta no se pasa de Aspirante", () => {
    expect(portalPath(nothing)).toMatchObject({ done: 0, total: 8, level: { id: "aspirante" }, next: { id: "verified" } });
    expect(portalPath(all)).toMatchObject({ done: 8, level: { id: "diosa" }, next: null });
    expect(portalPath({ ...all, portalReferrals: 0 })).toMatchObject({ done: 7, level: { id: "sacerdotisa" }, next: { id: "referral" } });
    expect(portalPath({ ...nothing, verified: true, storyChars: 300, inPortal: true })).toMatchObject({ done: 3, level: { id: "iniciada" }, next: { id: "redside" } });
    // Muchos pasos por fuera, pero sin entrar: sigue siendo Aspirante.
    expect(portalPath({ ...all, inPortal: false })).toMatchObject({ done: 7, level: { id: "aspirante" }, next: { id: "door" } });
    expect(portalPath({ ...nothing, redside: MIN_REDSIDE - 1 }).steps.find((s) => s.id === "redside")).toMatchObject({ done: false, progress: `${MIN_REDSIDE - 1} de 33 · mínimo ${MIN_REDSIDE}` });
    expect(portalPath({ ...nothing, storyChars: MIN_STORY_CHARS - 1 }).steps.find((s) => s.id === "story")!.done).toBe(false);
    expect(PATH_LEVELS.map((l) => l.min)).toEqual([0, 3, 6, 8]);
  });

  it("cada Amante de la demostración está en su punto del camino", async () => {
    const level = async (n: number) => {
      const path = portalPath(await portalPathFacts(uid(n)));
      return `${path.level.id}:${path.done}:${path.next?.id ?? "fin"}`;
    };
    expect(await level(10)).toBe("diosa:8:fin"); // Valeria
    expect(await level(11)).toBe("sacerdotisa:7:referral"); // Isis
    expect(await level(12)).toBe("sacerdotisa:6:piece"); // Lucrezia: convenio firmado, sin primera pieza
    expect(await level(13)).toBe("diosa:8:fin"); // Ishtar
    expect(await level(14)).toBe("iniciada:4:redside"); // Dita: cuatro Redside de seis
    expect(await level(15)).toBe("aspirante:2:door"); // Cleo: no ha cruzado
    expect(await level(16)).toBe("sacerdotisa:7:referral"); // Nyx
    expect(await level(17)).toBe("aspirante:2:door"); // Rosa: lo está leyendo
  });

  it("los hechos del camino no cuentan encuentros, citas ni ganancias", () => {
    const repo = readFileSync(new URL("../src/lib/repos/profile.ts", import.meta.url), "utf8");
    const sql = [...repo.matchAll(/`\s*((?:SELECT|UPDATE)[^`]*)`/g)].map((m) => m[1]).join("\n");
    for (const table of ["encounters", "appointments", "earnings", "contact_requests", "messages", "pleasure_orders", "pleasure_settlements", "commissions"]) expect(sql, table).not.toMatch(new RegExp(`\\b${table}\\b`));
    const view = readFileSync(new URL("../src/components/portal/portal-path.tsx", import.meta.url), "utf8");
    expect(view).toMatch(/no cobra, no cuenta y no premia encuentros/);
  });
});

describe("El perfil lo escribe su dueña", () => {
  it("solo una Amante edita, y solo el suyo", async () => {
    expect(can("professional", "profile.edit")).toBe(true);
    for (const role of ["member", "admin", "temple"] as const) expect(can(role, "profile.edit")).toBe(false);
    const mine = (await getOwnProfile(valeria))!;
    expect(mine).toMatchObject({ displayName: "Valeria Noir", motto: "La prisa es de mala educación." });
    // Un Amado no tiene perfil que editar aquí: no cambia nada.
    expect(await saveOwnProfile(adrian, { ...mine, displayName: "Otro" })).toBe(false);
    expect((await getOwnProfile(adrian))!.displayName).toBe("Adrián");
    expect(await saveOwnProfile(valeria, { ...mine, motto: "Una frase nueva de prueba.", tags: ["cena", "viajes"] })).toBe(true);
    expect(await getOwnProfile(valeria)).toMatchObject({ motto: "Una frase nueva de prueba.", tags: ["cena", "viajes"], story: mine.story });
    // El de Isis no se ha movido.
    expect((await getOwnProfile(uid(11)))!.motto).toBe("El cuerpo recuerda lo que la cabeza olvida.");
    expect(await saveOwnProfile(valeria, mine)).toBe(true);
  });

  it("quien visita el perfil lee su frase y su historia", async () => {
    const seen = (await getProfileByAlias("ishtar.rouge", adrian))!;
    expect(seen.motto).toBe("Primero se firma. Después se juega.");
    expect(seen.story).toContain("vengo del teatro");
  });

  it("la acción pasa por su permiso y por el filtro de la casa, y la base limita los tamaños", async () => {
    const action = readFileSync(new URL("../src/app/profile-actions.ts", import.meta.url), "utf8");
    expect(action).toMatch(/await guard\("profile\.edit"/);
    expect(action).toMatch(/safetyError\(\[d\.displayName, d\.bio, d\.motto, d\.story/);
    await expect(q(`UPDATE profiles SET motto = $2 WHERE user_id = $1::uuid`, [valeria, "x".repeat(121)])).rejects.toThrow();
    await expect(q(`UPDATE profiles SET story = $2 WHERE user_id = $1::uuid`, [valeria, "x".repeat(2001)])).rejects.toThrow();
  });
});
