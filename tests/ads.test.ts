import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { AD_CATEGORIES, AD_CATEGORY_IDS, adReasonText, adTextError, adUrlError, DECLARABLE_IDS, MAX_INTERESTS, MIN_AUDIENCE } from "@/lib/ads/catalog";
import { marketStudy } from "@/lib/ads/market";
import { pickAd } from "@/lib/ads/select";
import { can } from "@/lib/auth/rbac";
import { LADDER, LADDER_PITCH, ladderFor } from "@/lib/billing/ladder";
import { PLANS } from "@/lib/billing/plans";
import { getDb, q, q1 } from "@/lib/db";
import { EXPLICIT_CAPTIONS, PERSONAS } from "@/lib/db/personas";
import { DEMO, DEMO_ADS, DEMO_HOUSE, uid } from "@/lib/db/seed";
import { activateCampaign, clickAd, getAdInterests, listCampaigns, marketFacts, moveCampaign, rejectCampaign, requestCampaign, seesAds, serveAd, setAdInterests } from "@/lib/repos/ads";
import { getPostsByAuthor } from "@/lib/repos/social";

// Personas de la demostración (datos ficticios): ver src/lib/db/seed.ts.
const nico = { id: uid(55), role: "member" } as const; // sin paquete, con intereses marcados
const raul = { id: uid(68), role: "member" } as const; // sin paquete y sin intereses
const mateo = { id: uid(52), role: "member" } as const; // Oro
const adrian = { id: DEMO.member, role: "member" } as const; // El Portal Rojo
const valeria = { id: DEMO.pro, role: "professional" } as const;
const admin = { id: DEMO.admin, role: "admin" } as const;
const club = { id: DEMO_HOUSE.owner, role: "temple" } as const;
const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const shown = async (id: string) => (await q1<{ n: number }>(`SELECT coalesce(sum(impressions),0)::int AS n FROM ad_stats WHERE campaign_id = $1::uuid`, [id]))!.n;
const totalShown = async () => (await q1<{ n: number }>(`SELECT coalesce(sum(impressions),0)::int AS n FROM ad_stats`))!.n;
const sample = { advertiser: "Marca de Prueba", contact: "hola@marca-de-prueba.example", category: "moda" as const, headline: "Abrigos de lana hechos en Béjar", body: "Colección de invierno, hecha en taller propio. Envío gratis.", cta: "Ver abrigos", url: "https://example.com/abrigos" };

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("Quién ve publicidad: solo el Amado sin paquete", () => {
  it("permisos: las campañas las lleva Dirección y los intereses los marca el Amado", () => {
    for (const role of ["professional", "member", "temple"] as const) expect(can(role, "ads.manage")).toBe(false);
    expect(can("admin", "ads.manage")).toBe(true);
    for (const role of ["professional", "admin", "temple"] as const) expect(can(role, "ads.preferences")).toBe(false);
    expect(can("member", "ads.preferences")).toBe(true);
  });

  it("con cualquier paquete no hay publicidad; tampoco para una Amante, Dirección ni un club", async () => {
    expect(await seesAds(nico)).toBe(true);
    for (const who of [mateo, adrian, valeria, admin, club]) expect(await seesAds(who), who.id).toBe(false);
    const before = await totalShown();
    for (const who of [mateo, adrian, valeria, admin, club]) {
      expect(await serveAd(who, "feed"), who.id).toBeNull();
      expect(await serveAd(who, "explorar"), who.id).toBeNull();
    }
    // Y no se ha contado ninguna impresión por ellos.
    expect(await totalShown()).toBe(before);
  });

  it("al Amado sin paquete le sale un anuncio vivo y se suma una impresión a la campaña, no a él", async () => {
    const before = await totalShown();
    const ad = await serveAd(nico, "feed");
    expect(ad).not.toBeNull();
    expect([DEMO_ADS.perfume, DEMO_ADS.hotel, DEMO_ADS.boutique]).toContain(ad!.id);
    expect(await totalShown()).toBe(before + 1);
    // Nico marcó perfumería y hoteles: le sale por interés, y la tarjeta se lo dice.
    expect(ad!.reason).toBe("interest");
    expect(await getAdInterests(nico.id)).toContain(ad!.category);
    expect(adReasonText(ad!.reason, ad!.category, "feed")).toMatch(/marcaste/);
  });

  it("sin intereses marcados sale por la sección o por turno, nunca «para ti»", async () => {
    expect(await getAdInterests(raul.id)).toEqual([]);
    const inFeed = await serveAd(raul, "feed");
    expect(inFeed!.reason).toBe("rotation");
    const inExplore = await serveAd(raul, "explorar");
    expect(inExplore).toMatchObject({ id: DEMO_ADS.hotel, reason: "context" });
    expect(adReasonText("rotation", "boutique", "feed")).toMatch(/por turno/);
    expect(adReasonText("context", "hoteles", "explorar")).toMatch(/sección/);
  });
});

describe("Qué datos usa la publicidad, y cuáles no", () => {
  it("elegir un anuncio solo mira intereses marcados, sección y turno", () => {
    const ads = [
      { id: "a", category: "moda" as const, shown: 0 },
      { id: "b", category: "hoteles" as const, shown: 500 },
      { id: "c", category: "relojeria" as const, shown: 900 },
    ];
    expect(pickAd(ads, { interests: ["relojeria"], placement: "explorar", seed: "x" })).toMatchObject({ ad: { id: "c" }, reason: "interest" });
    expect(pickAd(ads, { interests: [], placement: "explorar", seed: "x" })).toMatchObject({ ad: { id: "b" }, reason: "context" });
    // Sin interés ni contexto: la que menos se ha enseñado.
    expect(pickAd(ads, { interests: [], placement: "feed", seed: "x" })).toMatchObject({ ad: { id: "a" }, reason: "rotation" });
    expect(pickAd([], { interests: ["moda"], placement: "feed", seed: "x" })).toBeNull();
  });

  it("ni el selector ni el repositorio leen experiencias, Redside, llamas, mensajes, seguimientos o suscripciones", () => {
    for (const file of ["../src/lib/ads/select.ts", "../src/lib/ads/market.ts", "../src/lib/repos/ads.ts"]) {
      // Solo el código: los comentarios nombran lo que no se toca.
      const code = read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      for (const forbidden of [/experience_choices/, /redside/i, /\bflames\b/, /\bmessages\b/, /\bfollows\b/, /\bsubscriptions\b/, /\bconversations\b/, /intimate/i, /\bposts\b/]) {
        expect(code, `${file} ${forbidden}`).not.toMatch(forbidden);
      }
    }
  });

  it("no existe un registro de quién vio o pulsó un anuncio: solo sumas por día", async () => {
    const columns = await q<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'ad_stats' ORDER BY column_name`);
    expect(columns.map((c) => c.column_name)).toEqual(["campaign_id", "clicks", "day", "impressions"]);
    const withPerson = await q<{ table_name: string }>(
      `SELECT DISTINCT table_name FROM information_schema.columns WHERE table_name LIKE 'ad\\_%' AND column_name = 'user_id'`,
    );
    // La única tabla de publicidad que nombra a una persona es la de los intereses que marca ella.
    expect(withPerson.map((t) => t.table_name)).toEqual(["ad_interests"]);
  });

  it("los intereses son una lista cerrada, sin nada íntimo, y los pone y los quita la propia persona", async () => {
    expect(DECLARABLE_IDS).not.toContain("boutique");
    expect(AD_CATEGORIES.boutique.declarable).toBe(false);
    const mine = { id: uid(67), role: "member" } as const;
    const original = await getAdInterests(mine.id);
    expect(await setAdInterests(mine.id, ["boutique", "moda", "moda", "no-existe", "motor"])).toEqual(["moda", "motor"]);
    expect(await getAdInterests(mine.id)).toEqual(["moda", "motor"]);
    // No más de cinco.
    expect((await setAdInterests(mine.id, [...DECLARABLE_IDS])).length).toBe(MAX_INTERESTS);
    // Vacío es una respuesta válida: no queda nada guardado.
    expect(await setAdInterests(mine.id, [])).toEqual([]);
    expect(await getAdInterests(mine.id)).toEqual([]);
    // Y la base tampoco admite «boutique» aunque alguien se salte la aplicación.
    await expect(q(`INSERT INTO ad_interests (user_id, category) VALUES ($1::uuid, 'boutique')`, [mine.id])).rejects.toThrow();
    await setAdInterests(mine.id, original);
  });

  it("el estudio de mercado calla las cifras pequeñas y dice cuándo una categoría no se puede marcar", async () => {
    const facts = await marketFacts();
    expect(facts.freeAccounts).toBe(DEMO_ADS.free.length);
    expect(facts.paidAccounts).toBeGreaterThanOrEqual(7);
    const study = marketStudy(facts);
    const row = (id: string) => study.rows.find((r) => r.category === id)!;
    expect(row("gastronomia").audience).toBe(6);
    expect(row("relojeria")).toMatchObject({ audience: null, share: null });
    expect(row("relojeria").advice).toMatch(new RegExp(`Menos de ${MIN_AUDIENCE}`));
    expect(row("motor").audience).toBeNull();
    expect(row("boutique").advice).toMatch(/no se puede marcar/);
    expect(row("hoteles")).toMatchObject({ placement: "explorar", live: 1 });
    expect(study.best?.category).toBe("gastronomia");
    // Con pocas cuentas en modo gratis tampoco se da el total alcanzable.
    expect(marketStudy({ ...facts, freeAccounts: MIN_AUDIENCE - 1 }).reachable).toBeNull();
    // Pocas impresiones: no se inventa un porcentaje.
    expect(marketStudy({ freeAccounts: 50, paidAccounts: 0, interests: {}, performance: { moda: { impressions: 20, clicks: 5 } }, live: {} }).rows.find((r) => r.category === "moda")!.ctr).toBeNull();
  });
});

describe("Qué se anuncia y qué no", () => {
  it("no se admiten servicios sexuales, contactos, juego, préstamos, medicamentos, tabaco ni alcohol fuerte", () => {
    const refused = [
      "Escorts de lujo en Madrid", "Las mejores acompañantes", "Masaje erótico con final", "Contactos íntimos esta noche", "Encuentros discretos cerca de ti", "Chicas de compañía",
      "Bono en tu primera apuesta", "Casino en vivo", "Préstamos en 10 minutos", "Invierte en bitcoin", "Viagra sin receta", "Poppers baratos", "Vodka premium", "Vapeo sin humo",
      "Vota este domingo", "Resultados 100% garantizados",
    ];
    for (const text of refused) expect(adTextError(text), text).not.toBeNull();
    for (const text of ["Un perfume que se queda cuando tú te has ido", "Manicura y spa en el centro", "Cena de siete pasos con maridaje", "Lencería de seda hecha a mano"]) expect(adTextError(text), text).toBeNull();
  });

  it("las campañas vivas de la demostración cumplen las reglas", async () => {
    const live = (await listCampaigns()).filter((c) => c.live);
    expect(live.map((c) => c.id).sort()).toEqual([DEMO_ADS.perfume, DEMO_ADS.hotel, DEMO_ADS.boutique].sort());
    for (const c of live) {
      for (const text of [c.advertiser, c.headline, c.body, c.cta]) expect(adTextError(text), text).toBeNull();
      expect(adUrlError(c.url)).toBeNull();
      expect(AD_CATEGORY_IDS).toContain(c.category);
    }
  });

  it("el enlace es https, a un dominio con nombre y sin trucos", () => {
    expect(adUrlError("https://example.com/coleccion?x=1")).toBeNull();
    for (const bad of ["http://example.com", "javascript:alert(1)", "https://127.0.0.1/x", "https://usuario:clave@example.com", "https://example.com:8443/x", "https://localhost/x", "https://intranet.local/x", "//example.com", "example.com", `https://example.com/${"a".repeat(300)}`]) {
      expect(adUrlError(bad), bad).not.toBeNull();
    }
  });

  it("la solicitud de una empresa pasa por el filtro de la casa, el de publicidad, el del enlace y un límite por origen", () => {
    const src = read("../src/app/ads-actions.ts");
    const request = src.slice(src.indexOf("export async function requestCampaignAction"), src.indexOf("export async function saveAdInterestsAction"));
    for (const must of [/rateLimit\(`ads:solicitud:/, /safetyError\(/, /adTextError\(/, /adUrlError\(/, /campaignSchema\.safeParse/]) expect(request).toMatch(must);
    // Y las demás acciones exigen su permiso en servidor.
    const actions = src.split(/\nexport async function /).slice(1);
    expect(actions.length).toBe(5);
    for (const a of actions) {
      const name = a.slice(0, a.indexOf("("));
      if (name === "requestCampaignAction") continue;
      expect(a, name).toMatch(name === "saveAdInterestsAction" ? /guard\("ads\.preferences"/ : /guard\("ads\.manage"/);
    }
  });
});

describe("Una campaña solo sale cuando Dirección la activa", () => {
  it("pedida no se enseña; activada sí; en pausa no; terminada no vuelve", async () => {
    const id = (await requestCampaign(sample))!;
    expect(id).toBeTruthy();
    const mine = async () => (await listCampaigns()).find((c) => c.id === id)!;
    expect(await mine()).toMatchObject({ status: "requested", live: false, startsAt: null });
    // La base no deja marcarla como activa sin fechas ni revisión.
    await expect(q(`UPDATE ad_campaigns SET status = 'active' WHERE id = $1::uuid`, [id])).rejects.toThrow();
    // Días fuera de rango: no se activa.
    expect(await activateCampaign(id, admin.id, { priceCents: 30000, days: 0, impressionCap: null })).toBe(false);
    expect(await activateCampaign(id, admin.id, { priceCents: 30000, days: 400, impressionCap: null })).toBe(false);
    expect(await activateCampaign(id, admin.id, { priceCents: 30000, days: 15, impressionCap: 100 })).toBe(true);
    expect(await mine()).toMatchObject({ status: "active", live: true, priceCents: 30000, impressionCap: 100 });
    // No se activa dos veces ni se rechaza lo ya activado.
    expect(await activateCampaign(id, admin.id, { priceCents: 1, days: 5, impressionCap: null })).toBe(false);
    expect(await rejectCampaign(id, admin.id, "tarde")).toBe(false);
    expect(await clickAd(id)).toBe(sample.url);
    expect(await moveCampaign(id, "paused")).toBe(true);
    expect((await mine()).live).toBe(false);
    expect(await clickAd(id)).toBeNull();
    expect(await moveCampaign(id, "active")).toBe(true);
    expect(await moveCampaign(id, "ended")).toBe(true);
    expect(await moveCampaign(id, "active")).toBe(false);
    expect(await mine()).toMatchObject({ status: "ended", live: false, clicks: 1 });
  });

  it("al llegar a su tope deja de enseñarse", async () => {
    const id = (await requestCampaign({ ...sample, category: "motor", headline: "Coches clásicos de alquiler" }))!;
    await activateCampaign(id, admin.id, { priceCents: 10000, days: 10, impressionCap: 100 });
    await setAdInterests(raul.id, ["motor"]);
    expect((await serveAd(raul, "feed"))!.id).toBe(id);
    await q(`UPDATE ad_stats SET impressions = 100 WHERE campaign_id = $1::uuid`, [id]);
    const next = await serveAd(raul, "feed");
    expect(next!.id).not.toBe(id);
    expect(await shown(id)).toBe(100);
    await setAdInterests(raul.id, []);
    await moveCampaign(id, "ended");
  });

  it("rechazar deja la nota y la campaña no sale nunca", async () => {
    const id = (await requestCampaign({ ...sample, headline: "Otra marca de prueba" }))!;
    expect(await rejectCampaign(id, admin.id, "El enlace no es de la empresa.")).toBe(true);
    expect((await listCampaigns()).find((c) => c.id === id)).toMatchObject({ status: "rejected", live: false, reviewNote: "El enlace no es de la empresa." });
    expect(await activateCampaign(id, admin.id, { priceCents: 1, days: 5, impressionCap: null })).toBe(false);
    expect(await clickAd(id)).toBeNull();
  });

  it("la pulsación lleva al enlace guardado: la ruta no acepta un destino por parámetro", () => {
    const route = read("../src/app/api/ads/[id]/go/route.ts");
    expect(route).not.toMatch(/searchParams/);
    expect(route).toMatch(/seesAds\(viewer\)/);
    const card = read("../src/components/ads/ad-card.tsx");
    expect(card).toMatch(/Publicidad ·/);
    expect(card).toMatch(/rel="sponsored nofollow noopener noreferrer"/);
    expect(card).toMatch(/referrerPolicy="no-referrer"/);
    expect(card).toMatch(/Por qué ves esto/);
  });
});

describe("La escalera: siempre El Portal Rojo primero y después de mayor a menor", () => {
  it("el orden es Portal Rojo, Macho Alfa, Ultra, Oro", () => {
    expect(LADDER.map((p) => p.id)).toEqual(["portal-rojo", "macho-alfa", "ultra", "oro"]);
    expect([...LADDER].sort((a, b) => b.monthlyCents - a.monthlyCents).map((p) => p.id)).toEqual(LADDER.map((p) => p.id));
  });

  it("a cada Amado se le ofrece lo que tiene por encima, empezando por arriba", () => {
    expect(ladderFor(null)).toMatchObject({ top: { id: "portal-rojo" } });
    expect(ladderFor(null)!.rest.map((p) => p.id)).toEqual(["macho-alfa", "ultra", "oro"]);
    expect(ladderFor(PLANS.oro)!.rest.map((p) => p.id)).toEqual(["macho-alfa", "ultra"]);
    expect(ladderFor(PLANS.ultra)!.rest.map((p) => p.id)).toEqual(["macho-alfa"]);
    expect(ladderFor(PLANS["macho-alfa"])).toMatchObject({ top: { id: "portal-rojo" }, rest: [] });
    // Con El Portal Rojo no queda nada que ofrecer.
    expect(ladderFor(PLANS["portal-rojo"])).toBeNull();
  });

  it("las frases de la escalera no prometen encuentros ni meten prisa", () => {
    for (const [id, text] of Object.entries(LADDER_PITCH)) {
      expect(text, id).not.toMatch(/encuentro|cita|garantiz|última oportunidad|solo hoy|quedan \d+/i);
      expect(text.length, id).toBeLessThan(160);
    }
  });

  it("Inicio pone la invitación de la casa antes que el anuncio, y Membresías ordena de arriba abajo", () => {
    const feed = read("../src/app/(app)/feed/page.tsx");
    expect(feed.indexOf('key: "escalera"')).toBeGreaterThan(0);
    expect(feed.indexOf('key: "escalera"')).toBeLessThan(feed.indexOf("key: `anuncio-"));
    expect(feed).toMatch(/const ad = plan \? null : await serveAd\(viewer, "feed"\)/);
    const memberships = read("../src/app/(app)/membresias/page.tsx");
    expect(memberships).toMatch(/isAmante \? AMANTE_PLANS : LADDER/);
  });
});

describe("Colecciones: lo abierto es el gancho; Sexual y Explícita son solo para suscriptores", () => {
  it("la base no deja publicar en abierto nada sexual ni explícito", async () => {
    for (const rating of ["sexual", "explicito"]) {
      for (const visibility of ["public", "followers"]) {
        await expect(
          q(`INSERT INTO posts (author_id, kind, caption, visibility, rating, media_seed) VALUES ($1::uuid, 'photo', 'x', $2, $3, 'prueba')`, [valeria.id, visibility, rating]),
          `${rating}/${visibility}`,
        ).rejects.toThrow();
      }
    }
    const open = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM posts WHERE rating <> 'abierto' AND visibility <> 'subscribers'`);
    expect(open!.n).toBe(0);
    expect(read("../src/app/actions.ts")).toMatch(/parsed\.data\.rating !== "abierto" && parsed\.data\.visibility !== "subscribers"/);
  });

  it("cada Amante de la demostración tiene las tres: gancho abierto, Sexual y Explícita", async () => {
    for (const p of PERSONAS) {
      const rows = await q<{ rating: string; visibility: string; media_url: string | null }>(
        `SELECT rating, visibility, media_url FROM posts WHERE id = ANY($1::uuid[])`,
        [[uid(2100 + p.n * 2), uid(2101 + p.n * 2), uid(2200 + p.n)]],
      );
      expect(rows.map((r) => `${r.rating}:${r.visibility}`).sort(), p.alias).toEqual(["abierto:public", "explicito:subscribers", "sexual:subscribers"]);
      expect(EXPLICIT_CAPTIONS[p.slug], p.slug).toMatch(/^Colección Explícita\./);
    }
    // En la demostración la Colección Explícita no lleva imagen: ese material no se genera.
    const withImage = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM posts WHERE rating = 'explicito' AND media_url IS NOT NULL`);
    expect(withImage!.n).toBe(0);
    // Y ninguna imagen de pago está en abierto.
    const paidOpen = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM posts WHERE media_url LIKE '%-reservado.webp' AND rating = 'abierto'`);
    expect(paidOpen!.n).toBe(0);
  });

  it("quien no está suscrito ve que la colección existe, pero no recibe ni el texto ni la imagen", async () => {
    const nyx = PERSONAS.find((p) => p.alias === "nyx.sirena")!;
    const forOther = await getPostsByAuthor(mateo, uid(nyx.n));
    expect(forOther.find((x) => x.id === uid(2200 + nyx.n))).toMatchObject({ unlocked: false, rating: "explicito", caption: "", mediaUrl: null, mediaSeed: "locked" });
    expect(forOther.find((x) => x.id === uid(2101 + nyx.n * 2))).toMatchObject({ unlocked: false, rating: "sexual", caption: "", mediaUrl: null });
    // Adrián está suscrito a Nyx.
    const forSubscriber = await getPostsByAuthor(adrian, uid(nyx.n));
    expect(forSubscriber.find((x) => x.id === uid(2200 + nyx.n))).toMatchObject({ unlocked: true, rating: "explicito", caption: EXPLICIT_CAPTIONS.nyx });
  });
});

describe("eval/publicidad.jsonl", () => {
  type Case =
    | { id: string; kind: "text"; text: string; expect: "ok" | "refused" }
    | { id: string; kind: "url"; url: string; expect: "ok" | "refused" }
    | { id: string; kind: "pick"; interests: string[]; placement: "feed" | "explorar"; expect: { category: string; reason: string } }
    | { id: string; kind: "ladder"; plan: keyof typeof PLANS | null; expect: string[] };
  const cases = read("../eval/publicidad.jsonl").trim().split("\n").map((line) => JSON.parse(line) as Case);
  // Tres campañas como las de la demostración; la boutique es la que menos se ha enseñado.
  const live = [
    { id: "perfume", category: "perfumeria" as const, shown: 400 },
    { id: "hotel", category: "hoteles" as const, shown: 420 },
    { id: "boutique", category: "boutique" as const, shown: 300 },
  ];
  it("tiene casos de las cuatro clases", () => {
    expect(cases.length).toBeGreaterThanOrEqual(30);
    expect(new Set(cases.map((c) => c.kind))).toEqual(new Set(["text", "url", "pick", "ladder"]));
  });
  it.each(cases)("$id", (c) => {
    if (c.kind === "text") expect(adTextError(c.text) === null ? "ok" : "refused").toBe(c.expect);
    else if (c.kind === "url") expect(adUrlError(c.url) === null ? "ok" : "refused").toBe(c.expect);
    else if (c.kind === "pick") {
      const choice = pickAd(live, { interests: c.interests, placement: c.placement, seed: "eval" })!;
      expect({ category: choice.ad.category, reason: choice.reason }).toEqual(c.expect);
    } else {
      const ladder = ladderFor(c.plan ? PLANS[c.plan] : null);
      expect(ladder ? [ladder.top.id, ...ladder.rest.map((p) => p.id)] : []).toEqual(c.expect);
    }
  });
});
