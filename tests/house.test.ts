import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { can, PERMISSIONS } from "@/lib/auth/rbac";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, DEMO_HOUSE, DEMO_TEMPLES, uid } from "@/lib/db/seed";
import { acceptHouseTerms, answerInvite, endByTemple, houseFaces, housesOf, housesOnProfile, inviteToHouse, leaveHouse, myHouse, myTemple, removeMyLogo, saveMyTemple, setHouseOnProfile, setMyLogo, templeContact, templeLogo } from "@/lib/repos/house";
import { getProfileByAlias } from "@/lib/repos/social";
import { affiliateTemple, listAllTemples } from "@/lib/repos/temples";
import { centerCrop, classifySource, composePrompt, describeSource, SOURCE_TEXT_MAX, sourceBrief, type SourceCard } from "@/lib/studio/source";
import { buildHouseTerms, checkLogo, HOUSE_TERMS, HOUSE_TERMS_VERSION, houseTermsHash, houseTermsIntact, LOGO_MAX_BYTES, REINVITE_AFTER_DAYS, sniffLogo, validPhone, validWebsite } from "@/lib/temples/house";
import { AFFILIATION_CLAUSES } from "@/lib/temples/network";

// Personas de la demostración (datos ficticios): ver src/lib/db/seed.ts.
const club = DEMO_HOUSE.owner; // lleva el Templo de Madrid
const valeria = DEMO.pro; // invitada, sin contestar
const isis = uid(11); // figura en la casa
const dita = uid(14);
const adrian = DEMO.member; // Amado con El Portal Rojo: ve la red
const mateo = uid(52); // Amado con Oro: no ve la red
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
const fields = { name: "Club de Prueba", legalName: "Titular de Prueba, S.L.", city: "Sevilla", zone: "Centro", address: "Calle Inventada 1", phone: "+34 600 000 001", website: "https://club-de-prueba.example", hours: "De jueves a domingo", description: "Un club de prueba.", spaces: ["Barra"], houseRules: "Respeto." };

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("La cuenta de un club no es una persona de la red", () => {
  it("su único permiso es llevar su Templo; ningún otro permiso de la app la admite", () => {
    for (const [permission, roles] of Object.entries(PERMISSIONS)) expect((roles as readonly string[]).includes("temple"), permission).toBe(permission === "temple.own");
    expect(can("temple", "temple.own")).toBe(true);
    for (const role of ["admin", "professional", "member"] as const) expect(can(role, "temple.own")).toBe(false);
    expect(can("professional", "temple.join")).toBe(true);
    expect(can("temple", "temple.join")).toBe(false);
  });

  it("las pantallas y acciones de personas no la dejan pasar", () => {
    const session = readFileSync(new URL("../src/lib/auth/session.ts", import.meta.url), "utf8");
    expect(session).toMatch(/if \(v\.role === "temple"\) redirect\("\/templo"\)/);
    const guard = readFileSync(new URL("../src/lib/auth/guard.ts", import.meta.url), "utf8");
    expect(guard).toMatch(/viewer\.role === "temple" \|\| !can/);
    // Rutas y acciones que no pasan por guard(): usan la sesión de persona.
    for (const file of ["../src/app/api/feed/route.ts", "../src/app/api/studio/live/route.ts", "../src/app/social-actions.ts"]) {
      const src = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(src, file).toMatch(/getPerson\(\)/);
      expect(src, file).not.toMatch(/getViewer\(\)/);
    }
  });

  it("no tiene perfil que nadie pueda abrir", async () => {
    expect(await getProfileByAlias("club.venus", adrian)).toBeNull();
    expect(await getProfileByAlias("club.venus", DEMO.admin)).toBeNull();
  });

  it("toda acción de la cuenta pasa por guardTemple y toda acción de la Amante por su permiso", () => {
    const src = readFileSync(new URL("../src/app/house-actions.ts", import.meta.url), "utf8");
    const actions = src.split(/\nexport async function /).slice(1);
    expect(actions.length).toBe(10);
    const hers = ["answerInviteAction", "leaveHouseAction", "showHouseOnProfileAction"];
    for (const a of actions) {
      const name = a.slice(0, a.indexOf("("));
      // Pagar la comisión de un Templo es de Dirección; lo demás, del club o de la Amante.
      expect(a, name).toMatch(name === "payTempleAction" ? /await guard\("commission\.pay"/ : hers.includes(name) ? /await guard\("temple\.join"/ : /await guardTemple\(/);
    }
  });
});

describe("Lo que un Templo no puede hacer, porque no existe", () => {
  it("el compromiso de la casa y el código de afiliación prohíben cobrar a una Amante", () => {
    expect(HOUSE_TERMS.join(" ")).toMatch(/no cobra a ninguna Amante por figurar, ni un porcentaje de lo que gane/);
    expect(HOUSE_TERMS.join(" ")).toMatch(/no crea, no usa y no pide la cuenta/);
    expect(HOUSE_TERMS.join(" ")).toMatch(/responde de su local/);
    expect(AFFILIATION_CLAUSES.join(" ")).toMatch(/ni alquiler, ni porcentaje, ni plaza/);
  });

  it("el repositorio de la casa no toca dinero, mensajes, deseos ni agenda de nadie", () => {
    const repo = readFileSync(new URL("../src/lib/repos/house.ts", import.meta.url), "utf8");
    // Solo las sentencias SQL (los comentarios también llevan comillas invertidas).
    const sql = [...repo.matchAll(/`\s*((?:SELECT|INSERT|UPDATE|DELETE)[^`]*)`/g)].map((m) => m[1]).join("\n");
    expect(sql.length).toBeGreaterThan(2000);
    for (const table of ["messages", "conversations", "choices", "flames", "encounters", "appointments", "services", "pleasure_", "payments", "invoices", "memberships", "commissions", "finance_", "red_", "vault", "help_requests", "sepa_"]) {
      expect(sql, table).not.toMatch(new RegExp(`\\b${table}`));
    }
    expect(sql).not.toMatch(/cents|fee|bps|price|amount/i);
    const migration = readFileSync(new URL("../db/migrations/0013_templos_cuenta.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
    expect(migration).not.toMatch(/cents|fee|bps|price|amount|commission|percent/i);
  });

  it("la cuenta solo lee de cada Amante su alias, su nombre visible, si está verificada y el estado", async () => {
    const list = await myHouse(club);
    expect(list.length).toBeGreaterThanOrEqual(2);
    for (const m of list) expect(Object.keys(m).sort()).toEqual(["alias", "answeredAt", "displayName", "endedAt", "endedBy", "id", "invitedAt", "status", "verified"]);
    expect(JSON.stringify(list)).not.toMatch(/@demo\.invalid|email/);
  });
});

describe("Compromiso de la casa", () => {
  it("mismo texto, misma huella; otro firmante u otra fecha, otra huella", () => {
    const a = { slug: "club-de-prueba-sevilla", signer: "Persona de Prueba", acceptedAt: "2026-12-07T10:00:00.000Z" };
    expect(buildHouseTerms(a)).toContain(HOUSE_TERMS_VERSION);
    expect(houseTermsHash(a)).toBe(houseTermsHash({ ...a }));
    expect(houseTermsHash({ ...a, signer: "Otra" })).not.toBe(houseTermsHash(a));
    expect(houseTermsIntact(a, HOUSE_TERMS_VERSION, houseTermsHash(a))).toBe(true);
    expect(houseTermsIntact(a, "casa-0", houseTermsHash(a))).toBe(false);
    expect(houseTermsIntact({ ...a, acceptedAt: "2026-12-08T10:00:00.000Z" }, HOUSE_TERMS_VERSION, houseTermsHash(a))).toBe(false);
  });

  it("la demostración trae el Templo de Madrid con cuenta, compromiso intacto y logotipo", async () => {
    const t = (await myTemple(club))!;
    expect(t).toMatchObject({ slug: DEMO_TEMPLES.madrid.slug, status: "affiliated", receptionCode: DEMO_TEMPLES.madrid.reception });
    expect(t.terms?.intact).toBe(true);
    expect(t.logo?.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect((await listAllTemples()).find((x) => x.slug === t.slug)).toMatchObject({ ownerAlias: "club.venus", houseTerms: true, houseSize: 1 });
  });
});

describe("Alta de un club por su propia cuenta", () => {
  const owner = uid(61);
  it("solo una cuenta de Templo da de alta un Templo, pendiente y sin que nadie lo vea", async () => {
    expect(await saveMyTemple(valeria, fields)).toEqual({ ok: false, reason: "account" });
    expect(await saveMyTemple(adrian, fields)).toEqual({ ok: false, reason: "account" });
    await q(`INSERT INTO users (id, email, role, adult_declared_at, onboarded_at) VALUES ($1, 'club.prueba@demo.invalid', 'temple', now(), now())`, [owner]);
    await q(`INSERT INTO profiles (user_id, alias, display_name, is_private) VALUES ($1, 'club.prueba', 'Cuenta de prueba', true)`, [owner]);
    expect(await myTemple(owner)).toBeNull();
    const res = await saveMyTemple(owner, fields);
    expect(res).toEqual({ ok: true, slug: "club-de-prueba-sevilla", created: true });
    expect(await myTemple(owner)).toMatchObject({ status: "pending", name: "Club de Prueba", phone: "+34 600 000 001", terms: null, logo: null });
    // Guardar otra vez edita; la dirección no cambia aunque cambie el nombre.
    expect(await saveMyTemple(owner, { ...fields, name: "Club de Prueba Dos" })).toEqual({ ok: true, slug: "club-de-prueba-sevilla", created: false });
    expect((await q(`SELECT 1 FROM temples WHERE owner_id = $1::uuid`, [owner])).length).toBe(1);
    expect(await templeContact((await myTemple(owner))!.id)).toBeNull(); // pendiente: sus datos no salen
  });

  it("una cuenta no toca el Templo de otra", async () => {
    const before = (await myTemple(club))!;
    await saveMyTemple(owner, { ...fields, name: "Intento" });
    expect((await myTemple(club))!.name).toBe(before.name);
    const venusMember = (await myHouse(club)).find((m) => m.alias === "isis.dorada")!;
    expect(await endByTemple(owner, venusMember.id)).toBeNull();
    expect((await myHouse(owner)).length).toBe(0);
  });

  it("sin compromiso aceptado no se invita ni Dirección puede afiliar", async () => {
    expect(await inviteToHouse(owner, "afro.dita")).toMatchObject({ ok: false, reason: "terms" });
    const t = (await myTemple(owner))!;
    expect(await affiliateTemple(t.id)).toBeNull();
    expect(await acceptHouseTerms(valeria, "Quien sea")).toBeNull();
    const accepted = await acceptHouseTerms(owner, "Titular de Prueba");
    expect(accepted?.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect((await myTemple(owner))!.terms).toMatchObject({ signer: "Titular de Prueba", intact: true, version: HOUSE_TERMS_VERSION });
    expect((await affiliateTemple(t.id))?.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect((await myTemple(owner))!.status).toBe("affiliated");
  });

  it("el logotipo se comprueba por sus bytes: solo PNG, JPEG o WebP y pequeño", async () => {
    expect(sniffLogo(PNG)).toBe("image/png");
    expect(sniffLogo(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffLogo(new TextEncoder().encode("RIFF0000WEBPVP8 "))).toBe("image/webp");
    expect(sniffLogo(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(sniffLogo(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(checkLogo(new Uint8Array(0))).toEqual({ ok: false, reason: "empty" });
    expect(checkLogo(new Uint8Array(LOGO_MAX_BYTES + 1))).toEqual({ ok: false, reason: "big" });
    expect(await setMyLogo(owner, new TextEncoder().encode("<svg></svg>"))).toEqual({ ok: false, reason: "type" });
    expect(await setMyLogo(valeria, PNG)).toEqual({ ok: false, reason: "temple" });
    expect(await setMyLogo(owner, PNG)).toEqual({ ok: true });
    const t = (await myTemple(owner))!;
    const logo = await templeLogo(t.slug, { id: adrian, role: "member" });
    expect(logo).toMatchObject({ mime: "image/png" });
    expect([...logo!.bytes]).toEqual([...PNG]);
    expect(await removeMyLogo(owner)).toBe(true);
    expect(await removeMyLogo(owner)).toBe(false);
    expect(await templeLogo(t.slug, { id: adrian, role: "member" })).toBeNull();
  });

  it("el logotipo de un Templo que no está en la red solo lo ven su cuenta y Dirección", async () => {
    const t = (await myTemple(owner))!;
    await setMyLogo(owner, PNG);
    await q(`UPDATE temples SET status = 'suspended' WHERE id = $1::uuid`, [t.id]);
    expect(await templeLogo(t.slug, { id: adrian, role: "member" })).toBeNull();
    expect(await templeLogo(t.slug, { id: owner, role: "temple" })).not.toBeNull();
    expect(await templeLogo(t.slug, { id: DEMO.admin, role: "admin" })).not.toBeNull();
    expect(await inviteToHouse(owner, "afro.dita")).toMatchObject({ ok: false, reason: "temple" });
    await q(`UPDATE temples SET status = 'affiliated' WHERE id = $1::uuid`, [t.id]);
  });

  it("teléfono y web con forma de teléfono y de web", () => {
    expect(validPhone("+34 600 000 000")).toBe(true);
    expect(validPhone("")).toBe(true);
    expect(validPhone("llámame")).toBe(false);
    expect(validPhone("12")).toBe(false);
    expect(validWebsite("https://club.example")).toBe(true);
    expect(validWebsite("")).toBe(true);
    expect(validWebsite("http://club.example")).toBe(false);
    expect(validWebsite("javascript:alert(1)")).toBe(false);
    expect(validWebsite("https://club.example con espacios")).toBe(false);
  });
});

describe("La casa: el Templo invita y solo ella decide", () => {
  it("se invita por alias a una Amante con cuenta; no a un Amado, ni dos veces", async () => {
    expect(await inviteToHouse(club, "adrian.m")).toMatchObject({ ok: false, reason: "pro" });
    expect(await inviteToHouse(club, "nadie.existe")).toMatchObject({ ok: false, reason: "pro" });
    expect(await inviteToHouse(club, "valeria.noir")).toMatchObject({ ok: false, reason: "exists" });
    expect(await inviteToHouse(club, "isis.dorada")).toMatchObject({ ok: false, reason: "exists" });
    expect(await inviteToHouse(valeria, "afro.dita")).toMatchObject({ ok: false, reason: "temple" });
    expect(await inviteToHouse(club, "afro.dita")).toMatchObject({ ok: true, proId: dita, templeName: "Templo de Venus" });
  });

  it("nadie contesta la invitación de otra, ni la cuenta del club por ella", async () => {
    const invite = (await housesOf(valeria)).find((h) => h.status === "invited")!;
    expect(invite.temple.slug).toBe(DEMO_TEMPLES.madrid.slug);
    expect(await answerInvite(isis, invite.id, true)).toBeNull();
    expect(await answerInvite(club, invite.id, true)).toBeNull();
    expect(await answerInvite(adrian, invite.id, true)).toBeNull();
    expect((await housesOf(valeria)).find((h) => h.id === invite.id)?.status).toBe("invited");
    // Invitada no es figurar: ni en la ficha del club ni en su perfil.
    expect((await houseFaces(DEMO_TEMPLES.madrid.id, adrian)).map((f) => f.alias)).not.toContain("valeria.noir");
    expect(await housesOnProfile(valeria)).toEqual([]);
  });

  it("al aceptar figura en la casa, y los datos del club salen en su perfil si ella quiere", async () => {
    const invite = (await housesOf(valeria)).find((h) => h.status === "invited")!;
    expect(await answerInvite(valeria, invite.id, true)).toMatchObject({ ownerId: club, templeName: "Templo de Venus" });
    expect(await answerInvite(valeria, invite.id, false)).toBeNull(); // ya contestada
    expect((await houseFaces(DEMO_TEMPLES.madrid.id, adrian)).map((f) => f.alias).sort()).toEqual(["isis.dorada", "valeria.noir"]);
    expect(await housesOnProfile(valeria)).toEqual([expect.objectContaining({ slug: DEMO_TEMPLES.madrid.slug, phone: "+34 600 000 000", website: "https://templo-de-venus.example", address: "Calle Inventada 12, Madrid", hasLogo: true })]);
    // Solo ella lo apaga; ni otra Amante ni el club.
    expect(await setHouseOnProfile(isis, invite.id, false)).toBe(false);
    expect(await setHouseOnProfile(club, invite.id, false)).toBe(false);
    expect(await setHouseOnProfile(valeria, invite.id, false)).toBe(true);
    expect(await housesOnProfile(valeria)).toEqual([]);
    // Sigue figurando en la ficha del club: eso lo aceptó; lo que apagó es su propio perfil.
    expect((await houseFaces(DEMO_TEMPLES.madrid.id, adrian)).map((f) => f.alias)).toContain("valeria.noir");
    expect(await setHouseOnProfile(valeria, invite.id, true)).toBe(true);
  });

  it("una Amante sin verificar no sale en la casa para nadie", async () => {
    await q(`UPDATE users SET age_verified_at = NULL WHERE id = $1::uuid`, [dita]);
    const invite = (await housesOf(dita)).find((h) => h.status === "invited")!;
    expect(await answerInvite(dita, invite.id, true)).not.toBeNull();
    expect((await houseFaces(DEMO_TEMPLES.madrid.id, adrian)).map((f) => f.alias)).not.toContain("afro.dita");
    expect((await myHouse(club)).find((m) => m.alias === "afro.dita")).toMatchObject({ status: "active", verified: false });
    await q(`UPDATE users SET age_verified_at = now() WHERE id = $1::uuid`, [dita]);
    expect((await houseFaces(DEMO_TEMPLES.madrid.id, adrian)).map((f) => f.alias)).toContain("afro.dita");
  });

  it("ella se va cuando quiere, y el club no puede volver a invitarla enseguida", async () => {
    const mine = (await housesOf(dita)).find((h) => h.status === "active")!;
    expect(await leaveHouse(isis, mine.id)).toBeNull();
    expect(await leaveHouse(club, mine.id)).toBeNull();
    expect(await leaveHouse(dita, mine.id)).toMatchObject({ ownerId: club });
    expect(await leaveHouse(dita, mine.id)).toBeNull();
    expect(await housesOf(dita)).toEqual([]);
    expect((await houseFaces(DEMO_TEMPLES.madrid.id, adrian)).map((f) => f.alias)).not.toContain("afro.dita");
    expect(await inviteToHouse(club, "afro.dita")).toMatchObject({ ok: false, reason: "wait" });
    // Pasado el plazo, sí.
    await q(`UPDATE temple_members SET ended_at = now() - make_interval(days => $2::int) WHERE pro_id = $1::uuid AND status = 'ended'`, [dita, REINVITE_AFTER_DAYS + 1]);
    expect(await inviteToHouse(club, "afro.dita")).toMatchObject({ ok: true });
  });

  it("si dice que no, tampoco se insiste", async () => {
    const invite = (await housesOf(dita)).find((h) => h.status === "invited")!;
    expect(await answerInvite(dita, invite.id, false)).not.toBeNull();
    expect(await housesOf(dita)).toEqual([]);
    expect(await inviteToHouse(club, "afro.dita")).toMatchObject({ ok: false, reason: "wait" });
    expect((await myHouse(club)).find((m) => m.alias === "afro.dita" && m.status === "declined")).toBeTruthy();
  });

  it("el club retira a quien quiera de su lista, y solo de la suya", async () => {
    const row = (await myHouse(club)).find((m) => m.alias === "valeria.noir" && m.status === "active")!;
    expect(await endByTemple(club, row.id)).toMatchObject({ proId: valeria });
    expect(await endByTemple(club, row.id)).toBeNull();
    expect(await housesOnProfile(valeria)).toEqual([]);
    // Que el club la retire no impide volver a invitarla: el plazo protege la decisión de ella, no la del club.
    expect(await inviteToHouse(club, "valeria.noir")).toMatchObject({ ok: true });
  });

  it("si el Templo se suspende, su casa deja de verse entera", async () => {
    expect((await housesOnProfile(isis)).length).toBe(1);
    await q(`UPDATE temples SET status = 'suspended' WHERE id = $1::uuid`, [DEMO_TEMPLES.madrid.id]);
    expect(await housesOnProfile(isis)).toEqual([]);
    expect(await houseFaces(DEMO_TEMPLES.madrid.id, adrian)).toEqual([]);
    expect(await templeContact(DEMO_TEMPLES.madrid.id)).toBeNull();
    expect(await housesOf(isis)).toEqual([]);
    await q(`UPDATE temples SET status = 'affiliated' WHERE id = $1::uuid`, [DEMO_TEMPLES.madrid.id]);
    expect((await housesOnProfile(isis)).length).toBe(1);
  });

  it("la base no admite dos pertenencias vivas, ni una cuenta que no sea de Templo como dueña de dos", async () => {
    await expect(q(`INSERT INTO temple_members (temple_id, pro_id, status, answered_at) VALUES ($1::uuid, $2::uuid, 'active', now())`, [DEMO_TEMPLES.madrid.id, isis])).rejects.toThrow();
    await expect(q(`UPDATE temples SET owner_id = $2::uuid WHERE id = $1::uuid`, [DEMO_TEMPLES.barcelona.id, club])).rejects.toThrow();
    await expect(q(`UPDATE temples SET website = 'javascript:alert(1)' WHERE id = $1::uuid`, [DEMO_TEMPLES.madrid.id])).rejects.toThrow();
    await expect(q(`UPDATE temples SET logo_mime = 'image/svg+xml' WHERE id = $1::uuid`, [DEMO_TEMPLES.madrid.id])).rejects.toThrow();
    expect((await q1<{ n: number }>(`SELECT count(*)::int AS n FROM users WHERE role = 'temple'`))!.n).toBeGreaterThanOrEqual(2);
  });
});

describe("Estudio de contenido: partir de un archivo propio", () => {
  type Case =
    | { id: string; kind: "classify"; name: string; mime: string; expect: string }
    | { id: string; kind: "crop"; w: number; h: number; ratio: number; expect: { sx: number; sy: number; sw: number; sh: number } }
    | { id: string; kind: "describe"; source: Pick<SourceCard, "kind" | "bytes" | "width" | "height" | "seconds">; expect: string };
  const cases = readFileSync(new URL("../eval/contenido.jsonl", import.meta.url), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Case);
  for (const c of cases) {
    it(`${c.kind} · ${c.id}`, () => {
      if (c.kind === "classify") expect(classifySource(c.name, c.mime)).toBe(c.expect);
      else if (c.kind === "crop") expect(centerCrop(c.w, c.h, c.ratio)).toEqual(c.expect);
      else expect(describeSource(c.source).replace(/ /g, " ")).toBe(c.expect);
    });
  }

  const card = (over: Partial<SourceCard>): SourceCard => ({ kind: "foto", name: "a.jpg", mime: "image/jpeg", bytes: 10, sha256: null, width: 1080, height: 1920, seconds: null, ...over });
  it("al generador solo llega la descripción, el encuadre y, de un texto, su guion", () => {
    expect(composePrompt("Portada con luz cálida", null, "")).toBe("Portada con luz cálida");
    expect(composePrompt("Portada con luz cálida", card({}), "esto se ignora")).toBe("Portada con luz cálida\n\nEncuadre de partida: vertical.");
    expect(composePrompt("Reel", card({ kind: "texto", name: "g.txt", width: null, height: null }), "Plano uno.")).toBe("Reel\n\nGuion adjunto:\nPlano uno.");
    expect(composePrompt("Reel", card({ kind: "audio", width: null, height: null }), "x")).toBe("Reel");
    expect(composePrompt("Reel", card({ kind: "texto" }), "a".repeat(SOURCE_TEXT_MAX + 500)).length).toBeLessThanOrEqual("Reel\n\nGuion adjunto:\n".length + SOURCE_TEXT_MAX + 40);
    expect(sourceBrief(card({ kind: "archivo" }))).toBe("");
  });

  it("el archivo no se sube: el formulario no lo envía y la acción no lo lee", () => {
    const picker = readFileSync(new URL("../src/components/studio/source-picker.tsx", import.meta.url), "utf8");
    const fileInput = picker.match(/<input[^>]*type="file"[\s\S]*?\/>/)![0];
    expect(fileInput).not.toMatch(/\sname=/);
    const action = readFileSync(new URL("../src/app/actions.ts", import.meta.url), "utf8");
    const body = action.slice(action.indexOf("export async function requestMedia"), action.indexOf("export async function refreshMediaJobs"));
    expect(body).not.toMatch(/instanceof File|arrayBuffer|\.stream\(\)/);
    // Qué es el archivo lo decide el servidor, no un campo del formulario.
    expect(body).toMatch(/classifySource\(s\.data\.name, s\.data\.mime\)/);
    expect(body).not.toMatch(/form\.get\("sourceKind"\)/);
    // Y lo que se escribe pasa el filtro de la casa, el nombre del archivo incluido.
    expect(body).toMatch(/safetyError\(`\$\{prompt\} \$\{source\?\.name/);
  });

  it("la ficha se guarda con la pieza y es de quien la creó", async () => {
    await q(
      `INSERT INTO media_jobs (owner_id, kind, prompt, provider, status, source_kind, source_name, source_mime, source_bytes, source_width, source_height, source_seconds)
       VALUES ($1::uuid, 'video', 'Reel de prueba con mi clip', 'simulation', 'queued', 'video', 'clip.mp4', 'video/mp4', 8598323, 1080, 1920, 14)`,
      [valeria],
    );
    const { getMediaJobs } = await import("@/lib/repos/studio");
    expect((await getMediaJobs(valeria)).find((j) => j.source_name === "clip.mp4")).toMatchObject({ source_kind: "video", source_width: 1080, source_seconds: 14 });
    expect((await getMediaJobs(isis)).some((j) => j.source_name === "clip.mp4")).toBe(false);
    await expect(q(`INSERT INTO media_jobs (owner_id, kind, prompt, provider, source_kind) VALUES ($1::uuid, 'video', 'Sin nombre de archivo', 'simulation', 'video')`, [valeria])).rejects.toThrow();
    await expect(q(`INSERT INTO media_jobs (owner_id, kind, prompt, provider, source_kind, source_name) VALUES ($1::uuid, 'video', 'Tipo inventado', 'simulation', 'ejecutable', 'x.exe')`, [valeria])).rejects.toThrow();
  });
});

// Mateo (Oro) no ve la red de Templos: tampoco la casa de nadie en su perfil. Lo decide `templeAccess` en la página.
describe("Quién ve la casa en un perfil", () => {
  it("la página del perfil solo la pide para quien ve la red", () => {
    const page = readFileSync(new URL("../src/app/(app)/perfil/[alias]/page.tsx", import.meta.url), "utf8");
    expect(page).toMatch(/\(await templeAccess\(viewer\)\)\.open \? await housesOnProfile\(profile\.userId\) : \[\]/);
    expect(mateo).toBeTruthy();
  });
});
