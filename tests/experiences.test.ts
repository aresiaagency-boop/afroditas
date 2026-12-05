import { beforeAll, describe, expect, it } from "vitest";
import { can } from "@/lib/auth/rbac";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, uid } from "@/lib/db/seed";
import { detailFor, EXPERIENCE_CARDS, EXPERIENCE_COUNT, EXPERIENCE_IDS, EXPERIENCES, UNIVERSE_META } from "@/lib/experiences/catalog";
import { sparksFor } from "@/lib/experiences/sparks";
import {
  addEncounter, affinity, amantesForAmado, answerFlame, createVaultItem, flamesForAmante, getChoices, grantVault, lightFlame,
  listEncounters, listVault, quenchFlame, revokeVault, setChoice, setEncounterNote, vaultAudience, vaultVisibleTo,
} from "@/lib/repos/experiences";
import { getFeed, getProfileByAlias, searchProfessionals } from "@/lib/repos/social";
import { screenText } from "@/lib/security/safety";

// Personas del seed: Valeria (Amante de demostración), Isis (uid 11), Adrián (Amado de demostración),
// Leo (uid 51, match con Valeria), Mateo (uid 52, llama pendiente), uid 53 (sin llama hacia Valeria).
const VALERIA = DEMO.pro;
const ISIS = uid(11);
const ADRIAN = DEMO.member;
const LEO = uid(51);
const MATEO = uid(52);
const SIN_LLAMA = uid(53);

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("catálogo de las 33 experiencias", () => {
  it("son exactamente 33, con identificador y número únicos", () => {
    expect(EXPERIENCES.length).toBe(33);
    expect(EXPERIENCE_COUNT).toBe(33);
    expect(new Set(EXPERIENCE_IDS).size).toBe(33);
    expect(EXPERIENCES.map((x) => x.n).sort((a, b) => a - b)).toEqual(Array.from({ length: 33 }, (_, i) => i + 1));
  });

  it("cada una trae relato, guía, raíz histórica, cuidados y chispa", () => {
    for (const x of EXPERIENCES) {
      expect(x.story.length, `${x.id}: relato`).toBeGreaterThan(200);
      expect(x.guide.length, `${x.id}: guía`).toBeGreaterThanOrEqual(3);
      expect(x.root.length, `${x.id}: raíz`).toBeGreaterThan(40);
      expect(x.care.length, `${x.id}: cuidados`).toBeGreaterThan(20);
      expect(x.spark.length, `${x.id}: chispa`).toBeGreaterThan(20);
      expect([1, 2, 3]).toContain(x.intensity);
      expect(Object.keys(UNIVERSE_META)).toContain(x.universe);
    }
  });

  it("los cuatro universos están representados", () => {
    const count = (u: string) => EXPERIENCES.filter((x) => x.universe === u).length;
    expect(["venus", "hathor", "ishtar", "aphrodite"].map(count).reduce((a, b) => a + b, 0)).toBe(33);
    for (const u of ["venus", "hathor", "ishtar", "aphrodite"]) expect(count(u)).toBeGreaterThanOrEqual(6);
  });

  it("todo el texto del catálogo pasa el filtro de tolerancia cero", () => {
    for (const x of EXPERIENCES) {
      for (const text of [x.name, x.line, x.root, x.story, x.care, x.spark, ...x.guide]) {
        expect(screenText(text), `${x.id}: «${text.slice(0, 60)}»`).toEqual({ allowed: true });
      }
    }
  });

  it("las tarjetas públicas no llevan ni relato ni guía", () => {
    for (const c of EXPERIENCE_CARDS) {
      expect(c).not.toHaveProperty("story");
      expect(c).not.toHaveProperty("guide");
    }
  });
});

describe("dos voces: relato para el Amado, guía para la Amante", () => {
  it("la Amante recibe la guía y nunca el relato", () => {
    const d = detailFor("professional", "uncion")!;
    expect(d.voice).toBe("guia");
    expect(d.guide!.length).toBeGreaterThan(0);
    expect(d.story).toBeUndefined();
  });
  it("el Amado recibe el relato y nunca la guía", () => {
    const d = detailFor("member", "uncion")!;
    expect(d.voice).toBe("relato");
    expect(d.story!.length).toBeGreaterThan(0);
    expect(d.guide).toBeUndefined();
  });
  it("una experiencia inexistente no devuelve nada", () => {
    expect(detailFor("member", "no-existe")).toBeNull();
  });
});

describe("afinidad", () => {
  it("separa lo compartido de lo que elige solo cada parte, en el orden del catálogo", () => {
    const a = affinity(["villa", "primer-cafe", "uncion"], ["uncion", "simposio", "primer-cafe"]);
    expect(a.shared).toEqual(["primer-cafe", "uncion"]);
    expect(a.mine).toEqual(["villa"]);
    expect(a.theirs).toEqual(["simposio"]);
  });
  it("ignora identificadores que no están en el catálogo", () => {
    expect(affinity(["inventada"], ["inventada"]).shared).toEqual([]);
  });
  it("guardar una elección es idempotente y rechaza experiencias inexistentes", async () => {
    expect(await setChoice(SIN_LLAMA, "no-existe", true)).toBe(false);
    await setChoice(SIN_LLAMA, "tablilla", true);
    await setChoice(SIN_LLAMA, "tablilla", true);
    expect((await getChoices(SIN_LLAMA)).filter((x) => x === "tablilla").length).toBe(1);
    await setChoice(SIN_LLAMA, "tablilla", false);
    expect(await getChoices(SIN_LLAMA)).not.toContain("tablilla");
  });
});

describe("llamas y match", () => {
  it("solo el Amado enciende y solo la Amante corresponde (permisos)", () => {
    expect(can("member", "flame.light")).toBe(true);
    expect(can("professional", "flame.light")).toBe(false);
    expect(can("professional", "flame.answer")).toBe(true);
    expect(can("member", "flame.answer")).toBe(false);
    expect(can("admin", "flame.light")).toBe(false);
  });

  it("la Amante solo ve a los Amados que la eligieron, y de sus deseos solo lo que coincide", async () => {
    const flames = await flamesForAmante(VALERIA);
    const ids = flames.map((f) => f.userId);
    expect(ids).toContain(LEO);
    expect(ids).toContain(MATEO);
    expect(ids).not.toContain(SIN_LLAMA);
    expect(ids).not.toContain(ADRIAN);
    const offers = new Set(await getChoices(VALERIA));
    for (const f of flames) for (const id of f.shared) expect(offers.has(id)).toBe(true);
  });

  it("el Amado ve a todas las Amantes ordenadas por coincidencias", async () => {
    const list = await amantesForAmado(ADRIAN);
    expect(list.length).toBeGreaterThan(3);
    const n = list.map((a) => a.shared.length);
    expect([...n].sort((a, b) => b - a)).toEqual(n);
    expect(list.find((a) => a.userId === ISIS)!.flame).toBe("match");
  });

  it("encender es idempotente; corresponder abre una única conversación", async () => {
    const first = await lightFlame(ADRIAN, "valeria.noir");
    expect(first).toEqual({ proId: VALERIA, fresh: true });
    expect((await lightFlame(ADRIAN, "valeria.noir"))!.fresh).toBe(false);
    expect((await amantesForAmado(ADRIAN)).find((a) => a.userId === VALERIA)!.flame).toBe("lit");

    const conv = await answerFlame(VALERIA, ADRIAN);
    expect(conv).toBeTruthy();
    expect(await answerFlame(VALERIA, ADRIAN)).toBe(conv);
    expect((await amantesForAmado(ADRIAN)).find((a) => a.userId === VALERIA)!.flame).toBe("match");
    const n = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM conversations WHERE pro_id = $1::uuid AND member_id = $2::uuid`, [VALERIA, ADRIAN]);
    expect(n!.n).toBe(1);
  });

  it("no hay match sin llama previa del Amado", async () => {
    expect(await answerFlame(VALERIA, SIN_LLAMA)).toBeNull();
  });

  it("una llama se puede apagar antes del match, pero un match no se borra apagándola", async () => {
    await lightFlame(SIN_LLAMA, "valeria.noir");
    await quenchFlame(SIN_LLAMA, "valeria.noir");
    expect((await flamesForAmante(VALERIA)).map((f) => f.userId)).not.toContain(SIN_LLAMA);
    await quenchFlame(LEO, "valeria.noir");
    expect((await flamesForAmante(VALERIA)).find((f) => f.userId === LEO)!.flame).toBe("match");
  });

  it("no se enciende una llama hacia quien no es Amante ni hacia un alias inexistente", async () => {
    expect(await lightFlame(ADRIAN, "no.existe.nadie")).toBeNull();
    const leo = await q1<{ alias: string }>(`SELECT alias FROM profiles WHERE user_id = $1::uuid`, [LEO]);
    expect(await lightFlame(ADRIAN, leo!.alias)).toBeNull();
  });

  it("un bloqueo impide encender y corresponder", async () => {
    const pro = uid(12);
    const alias = (await q1<{ alias: string }>(`SELECT alias FROM profiles WHERE user_id = $1::uuid`, [pro]))!.alias;
    await q(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`, [pro, SIN_LLAMA]);
    expect(await lightFlame(SIN_LLAMA, alias)).toBeNull();
    expect((await amantesForAmado(SIN_LLAMA)).map((a) => a.userId)).not.toContain(pro);
    await q(`DELETE FROM blocks WHERE blocker_id = $1::uuid AND blocked_id = $2::uuid`, [pro, SIN_LLAMA]);
  });
});

describe("una Amante sin verificar no es visible", () => {
  const NUEVA = uid(13);
  const alias = async () => (await q1<{ alias: string }>(`SELECT alias FROM profiles WHERE user_id = $1::uuid`, [NUEVA]))!.alias;
  const hide = () => q(`UPDATE users SET age_verified_at = NULL WHERE id = $1::uuid`, [NUEVA]);
  const show = () => q(`UPDATE users SET age_verified_at = now() WHERE id = $1::uuid`, [NUEVA]);

  it("no aparece en búsqueda, afinidades, feed ni perfil, y no admite llamas", async () => {
    const a = await alias();
    await hide();
    try {
      expect((await searchProfessionals(ADRIAN, {})).map((p) => p.userId)).not.toContain(NUEVA);
      expect((await amantesForAmado(ADRIAN)).map((p) => p.userId)).not.toContain(NUEVA);
      expect(await getProfileByAlias(a, ADRIAN)).toBeNull();
      expect(await lightFlame(ADRIAN, a)).toBeNull();
      let cursor: string | null = null;
      do {
        const page = await getFeed({ id: ADRIAN, role: "member" }, cursor, 24);
        expect(page.posts.map((p) => p.author.alias)).not.toContain(a);
        cursor = page.nextCursor;
      } while (cursor);
    } finally {
      await show();
    }
  });

  it("ella se ve a sí misma y administración también", async () => {
    const a = await alias();
    await hide();
    try {
      expect(await getProfileByAlias(a, NUEVA)).not.toBeNull();
      expect(await getProfileByAlias(a, DEMO.admin)).not.toBeNull();
    } finally {
      await show();
    }
  });

  it("verificada, vuelve a aparecer", async () => {
    expect((await searchProfessionals(ADRIAN, {})).map((p) => p.userId)).toContain(NUEVA);
    expect(await getProfileByAlias(await alias(), ADRIAN)).not.toBeNull();
  });
});

describe("chispas", () => {
  const base = { shared: ["convivium", "simposio", "uncion"], lastMemory: null, seed: "c1" };
  it("propone como mucho tres y son deterministas", () => {
    const a = sparksFor({ ...base, asAmante: false });
    expect(a.length).toBeGreaterThan(0);
    expect(a.length).toBeLessThanOrEqual(3);
    expect(sparksFor({ ...base, asAmante: false })).toEqual(a);
  });
  it("recuerda el último encuentro si lo hay", () => {
    const a = sparksFor({ ...base, asAmante: true, lastMemory: { title: "Cena en la azotea", experienceId: "convivium" } });
    expect(a[0]).toContain("Cena en la azotea");
  });
  it("sin coincidencias sigue habiendo una frase para empezar", () => {
    expect(sparksFor({ shared: [], asAmante: false, lastMemory: null, seed: "x" }).length).toBe(1);
  });
  it("ninguna chispa pone precio, fija una cita ni choca con el filtro de seguridad", () => {
    for (const asAmante of [true, false]) {
      for (const x of EXPERIENCES) {
        for (const s of sparksFor({ shared: [x.id], asAmante, lastMemory: { title: "Aquella tarde", experienceId: x.id }, seed: x.id })) {
          expect(s).not.toMatch(/€|\beuros?\b|\btarifa|\bprecio/i);
          expect(screenText(s)).toEqual({ allowed: true });
        }
      }
    }
  });
});

describe("memoria de encuentros", () => {
  const conv = async (pro: string, member: string) =>
    (await q1<{ id: string }>(`SELECT id FROM conversations WHERE pro_id = $1::uuid AND member_id = $2::uuid`, [pro, member]))!.id;

  it("cada parte lee solo su propia nota", async () => {
    const id = await conv(VALERIA, LEO);
    const hers = await listEncounters(id, VALERIA);
    const his = await listEncounters(id, LEO);
    expect(hers.length).toBe(2);
    expect(his.map((e) => e.id).sort()).toEqual(hers.map((e) => e.id).sort());
    expect(hers.find((e) => e.title === "Cena en la azotea")!.myNote).toContain("vino");
    expect(his.find((e) => e.title === "Cena en la azotea")!.myNote).toBe("");
  });

  it("escribir mi nota no toca la de la otra persona", async () => {
    const id = await conv(VALERIA, LEO);
    const target = (await listEncounters(id, LEO))[0]!;
    const before = (await listEncounters(id, VALERIA)).find((e) => e.id === target.id)!.myNote;
    expect(await setEncounterNote(target.id, LEO, "Volver en primavera.")).toBe(true);
    expect((await listEncounters(id, LEO)).find((e) => e.id === target.id)!.myNote).toBe("Volver en primavera.");
    expect((await listEncounters(id, VALERIA)).find((e) => e.id === target.id)!.myNote).toBe(before);
  });

  it("quien no pertenece a la conversación ni lee ni escribe", async () => {
    const id = await conv(VALERIA, LEO);
    expect(await listEncounters(id, MATEO)).toEqual([]);
    const target = (await listEncounters(id, LEO))[0]!;
    expect(await setEncounterNote(target.id, MATEO, "intrusión")).toBe(false);
  });

  it("solo la Amante de esa conversación añade un recuerdo", async () => {
    const id = await conv(VALERIA, LEO);
    const data = { title: "Paseo por el Retiro", happenedOn: "2026-11-20", experienceId: "primer-cafe", note: "" };
    expect(await addEncounter(id, ISIS, data)).toBe(false);
    expect(await addEncounter(id, VALERIA, data)).toBe(true);
    expect((await listEncounters(id, LEO)).map((e) => e.title)).toContain("Paseo por el Retiro");
  });
});

describe("reservado: ella decide a quién, qué y hasta cuándo", () => {
  it("un permiso vigente se ve; uno caducado, no", async () => {
    const titles = (await vaultVisibleTo(LEO, VALERIA)).map((i) => i.title);
    expect(titles).toContain("Sesión del espejo");
    expect(titles).not.toContain("Azotea, última luz"); // permiso caducado hace 24 h
    expect(titles).not.toContain("Ensayo de las siete prendas"); // nunca concedido
  });

  it("sin permiso no se ve nada", async () => {
    expect(await vaultVisibleTo(MATEO, VALERIA)).toEqual([]);
    expect(await vaultVisibleTo(SIN_LLAMA, VALERIA)).toEqual([]);
  });

  it("solo puede dar permiso a sus matches", async () => {
    const audience = (await vaultAudience(VALERIA)).map((a) => a.userId);
    expect(audience).toContain(LEO);
    expect(audience).not.toContain(MATEO);
    const item = await createVaultItem(VALERIA, "photo", "Prueba de permisos");
    expect(await grantVault(VALERIA, item, MATEO, 24)).toBe(false);
    expect(await grantVault(VALERIA, item, LEO, 24)).toBe(true);
    expect((await vaultVisibleTo(LEO, VALERIA)).map((i) => i.id)).toContain(item);
  });

  it("nadie concede permisos sobre piezas ajenas", async () => {
    const item = (await listVault(VALERIA))[0]!.id;
    expect(await grantVault(ISIS, item, ADRIAN, null)).toBe(false);
  });

  it("revocar retira el acceso al momento", async () => {
    const item = await createVaultItem(VALERIA, "video", "Prueba de revocación");
    await grantVault(VALERIA, item, LEO, null);
    expect((await vaultVisibleTo(LEO, VALERIA)).map((i) => i.id)).toContain(item);
    await revokeVault(VALERIA, item, LEO);
    expect((await vaultVisibleTo(LEO, VALERIA)).map((i) => i.id)).not.toContain(item);
  });

  it("un bloqueo oculta lo concedido", async () => {
    await q(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`, [VALERIA, LEO]);
    expect(await vaultVisibleTo(LEO, VALERIA)).toEqual([]);
    await q(`DELETE FROM blocks WHERE blocker_id = $1::uuid AND blocked_id = $2::uuid`, [VALERIA, LEO]);
  });
});
