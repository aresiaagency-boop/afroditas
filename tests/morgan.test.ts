import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { isDirector } from "@/lib/auth/director";
import { can } from "@/lib/auth/rbac";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, DEMO_FANTASIES, DEMO_HOUSE, uid } from "@/lib/db/seed";
import { amanteBrief, configured, directionAdvice, distribute, MORGAN_INSTRUCTIONS, opportunities, settingsError, simulateMorgan, splitOperation, weeklyGoal, ZERO_SETTINGS, type AmanteFacts, type MorganSettings } from "@/lib/finance/morgan";
import { PLAN_KINDS } from "@/lib/finance/services";
import { PLATFORM_FEE_BPS } from "@/lib/finance/settlement";
import { getNickname, listOwn, listPending, listWall, MAX_PENDING, reviewFantasy, setNickname, shareFantasy, withdrawFantasy } from "@/lib/repos/fantasies";
import { amanteShares, collaboratorMonths, demandStats, getSettings, houseIncome, listShareDues, payShares, peopleTotals, productStats, recordPackage, saveSettings, setActive, syncMorgan } from "@/lib/repos/morgan";
import { houseCommissions } from "@/lib/repos/temple-commissions";
import { screenText } from "@/lib/security/safety";

// Personas de la demostración (datos ficticios). Los porcentajes de estos tests son de ejemplo, no los de la casa.
const admin = { id: DEMO.admin, role: "admin" } as const;
const valeria = DEMO.pro; // no figura en ninguna casa: «llega sola»
const isis = uid(11); // figura en la casa del Templo de Madrid
const club = DEMO_HOUSE.owner;
const ivan = uid(58);
const raul = uid(68);
const EXAMPLE = { ceoBps: 500, soloBps: 1200, teamBps: 900, collabBps: 300, partnerBps: 3000, companyBps: 3000, costBps: 1000, partnerLabel: "Socio de prueba" };
const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const code = (file: string) => read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("Confidencialidad: los porcentajes no están en el código", () => {
  it("la configuración nace a cero y a cero no reparte nada", async () => {
    const s = await getSettings();
    expect({ ...s, partnerLabel: "" }).toEqual({ ...ZERO_SETTINGS, partnerLabel: "" });
    expect(configured(s)).toBe(false);
    await syncMorgan();
    expect((await q1<{ n: number }>(`SELECT count(*)::int AS n FROM morgan_shares`))!.n).toBe(0);
  });

  it("ni la migración, ni los datos de ejemplo, ni el cálculo llevan porcentajes del reparto escritos", () => {
    const migration = read("../db/migrations/0019_morgan.sql");
    for (const column of ["ceo_bps", "solo_bps", "team_bps", "collab_bps", "partner_bps", "company_bps", "cost_bps"]) expect(migration).toMatch(new RegExp(`${column}\\s+integer NOT NULL DEFAULT 0 `));
    expect(migration).toMatch(/INSERT INTO morgan_settings DEFAULT VALUES/);
    expect(read("../src/lib/db/seed.ts")).not.toMatch(/morgan_settings|morgan_shares/);
    for (const file of ["../src/lib/finance/morgan.ts", "../src/lib/repos/morgan.ts", "../src/components/morgan/morgan-director.tsx"]) {
      expect(code(file), file).not.toMatch(/(ceo|solo|team|collab|partner|company)Bps:\s*[1-9]/);
      expect(code(file), file).not.toMatch(/_bps\s*=\s*[1-9]/);
    }
  });

  it("ninguna pantalla pública ni la lista de precios toca el reparto", () => {
    const publicFiles = ["../src/app/page.tsx", "../src/app/anunciate/page.tsx", "../src/app/entrar/page.tsx", "../src/components/shell/landing-sections.tsx", "../src/app/(app)/precios/page.tsx", "../src/app/(app)/membresias/page.tsx"];
    for (const file of publicFiles) expect(read(file), file).not.toMatch(/morgan|(ceo|solo|team|collab|partner|company|cost)_?bps|PLATFORM_FEE/i);
  });

  it("solo el Director General: administración sin ese correo no lo es, y nadie más tampoco", async () => {
    const before = process.env.DIRECTOR_EMAILS;
    delete process.env.DIRECTOR_EMAILS;
    expect(await isDirector(admin)).toBe(true); // en la demostración, la cuenta de administración de ejemplo
    for (const who of [{ id: valeria, role: "professional" }, { id: ivan, role: "member" }, { id: club, role: "temple" }, null]) expect(await isDirector(who)).toBe(false);
    process.env.DIRECTOR_EMAILS = "otra.persona@direccion.example";
    expect(await isDirector(admin)).toBe(false);
    const mine = await q1<{ email: string }>(`SELECT email FROM users WHERE id = $1::uuid`, [admin.id]);
    process.env.DIRECTOR_EMAILS = `otra.persona@direccion.example, ${mine!.email.toUpperCase()}`;
    expect(await isDirector(admin)).toBe(true);
    if (before === undefined) delete process.env.DIRECTOR_EMAILS;
    else process.env.DIRECTOR_EMAILS = before;
  });

  it("toda acción del reparto exige ser el Director General; la de la Amante, su permiso y su pase; todas dejan apunte", () => {
    const src = read("../src/app/morgan-actions.ts");
    const actions = src.split(/\nexport async function /).slice(1);
    expect(actions.map((a) => a.slice(0, a.indexOf("("))).sort()).toEqual(["askMorganAction", "payMorganShareAction", "saveMorganSettingsAction", "setMorganActiveAction"]);
    for (const a of actions) {
      const name = a.slice(0, a.indexOf("("));
      expect(a, name).toMatch(/await audit\(/);
      if (name === "askMorganAction") {
        expect(a).toMatch(/guard\("finance\.own"/);
        expect(a).toMatch(/hasPass\("finanzas", v\.id\)/);
      } else expect(a, name).toMatch(/await director\(\)/);
    }
    expect(src).toMatch(/guard\("finance\.manage"[\s\S]*?isDirector\(v\)/);
    // La auditoría de los ajustes no copia las cifras.
    expect(src).toMatch(/audit\(v\.id, "morgan\.settings", "reparto"\);/);
    const page = read("../src/app/(app)/admin/finanzas/page.tsx");
    expect(page).toMatch(/director \? <MorganForDirector \/> : <DirectorOnlyNotice \/>/);
  });
});

describe("El cálculo del reparto", () => {
  const s: MorganSettings = { ...EXAMPLE, activeSince: null };

  it("sale de la parte de la casa y nunca reparte más de lo que hay", () => {
    for (const house of [0, 1, 999, 2000, 149000]) {
      for (const withCollab of [false, true]) {
        const r = splitOperation(house, s, withCollab);
        expect(r.costCents + r.netCents).toBe(house);
        expect(r.ceoCents + r.restCents).toBe(r.netCents);
        expect(r.amanteCents + r.collabCents).toBeLessThanOrEqual(r.restCents);
        if (!withCollab) expect(r.collabCents).toBe(0);
      }
    }
  });

  it("el reparto del ecosistema cuadra al céntimo: nada se pierde ni se inventa", () => {
    const d = distribute({ plansCents: 31000, packagesCents: 420000, adsCents: 195000 }, { amantesCents: 5210, collabsCents: 930 }, s);
    expect(d.houseCents).toBe(646000);
    expect(d.costCents + d.netCents).toBe(d.houseCents);
    expect(d.ceoCents + d.restCents).toBe(d.netCents);
    expect(d.amantesCents + d.collabsCents + d.partnerCents + d.companyCents + d.unassignedCents).toBe(d.restCents);
    expect(distribute({ plansCents: 0, packagesCents: 0, adsCents: 0 }, { amantesCents: 0, collabsCents: 0 }, ZERO_SETTINGS).netCents).toBe(0);
  });

  it("no se guardan porcentajes imposibles, ni en la aplicación ni en la base", async () => {
    expect(settingsError(EXAMPLE)).toBeNull();
    expect(settingsError({ ...EXAMPLE, ceoBps: 5001 })).toMatch(/50 %/);
    expect(settingsError({ ...EXAMPLE, partnerBps: 5000, companyBps: 5000 })).toMatch(/más del 100 %/);
    expect(settingsError({ ...EXAMPLE, partnerLabel: "A" })).toMatch(/socio/);
    await expect(q(`UPDATE morgan_settings SET solo_bps = 3000, partner_bps = 4000, company_bps = 4000 WHERE one`)).rejects.toThrow();
    await expect(q(`UPDATE morgan_settings SET ceo_bps = 6000 WHERE one`)).rejects.toThrow();
    await expect(q(`INSERT INTO morgan_settings (one) VALUES (false)`)).rejects.toThrow();
  });
});

describe("Morgan reparte: quién recibe qué y quién lo ve", () => {
  it("apagado no apunta nada; encendido, solo lo posterior a su fecha", async () => {
    await saveSettings(admin.id, EXAMPLE);
    expect(configured(await getSettings())).toBe(true);
    await syncMorgan();
    expect((await peopleTotals()).amantesCents).toBe(0);
    await setActive(admin.id, true);
    await syncMorgan();
    // Las liquidaciones de ejemplo son anteriores a hoy: no entran.
    expect((await q1<{ n: number }>(`SELECT count(*)::int AS n FROM morgan_shares`))!.n).toBe(0);
  });

  it("con Morgan en marcha, cada plan liquidado deja su parte a la Amante y, si figura en una casa, a su colaborador", async () => {
    const before = await q1<{ net: number; fee: number; n: number }>(`SELECT sum(net_cents)::int AS net, sum(fee_cents)::int AS fee, count(*)::int AS n FROM pleasure_settlements`);
    await q(`UPDATE morgan_settings SET active_since = now() - interval '400 days' WHERE one`);
    await syncMorgan();
    await syncMorgan(); // dos veces: no duplica
    const rows = await q<{ role: string; pro_id: string; temple_id: string | null; house_cents: number; net_cents: number; bps: number; amount_cents: number }>(
      `SELECT role, pro_id, temple_id, house_cents, net_cents, bps, amount_cents FROM morgan_shares WHERE source = 'plan'`,
    );
    const live = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM pleasure_settlements WHERE status IN ('verified','paid') AND fee_cents > 0`);
    expect(rows.filter((r) => r.role === "amante").length).toBe(live!.n);
    const s = { ...EXAMPLE, activeSince: "x" };
    for (const r of rows) {
      const split = splitOperation(r.house_cents, s, r.role === "colaborador" || r.bps === EXAMPLE.teamBps);
      expect(r.net_cents).toBe(split.restCents);
      expect(r.amount_cents).toBe(r.role === "amante" ? split.amanteCents : split.collabCents);
      expect(r.amount_cents).toBeLessThanOrEqual(r.house_cents);
    }
    // Valeria llega sola; Isis figura en una casa y su colaborador cobra la suya.
    expect(rows.filter((r) => r.pro_id === valeria).every((r) => r.role === "amante" && r.bps === EXAMPLE.soloBps)).toBe(true);
    const ofIsis = rows.filter((r) => r.pro_id === isis);
    if (ofIsis.length) {
      expect(ofIsis.filter((r) => r.role === "amante").every((r) => r.bps === EXAMPLE.teamBps)).toBe(true);
      expect(ofIsis.some((r) => r.role === "colaborador" && r.temple_id)).toBe(true);
    }
    // Lo que cobran ellas por sus planes no ha cambiado ni un céntimo.
    expect(await q1(`SELECT sum(net_cents)::int AS net, sum(fee_cents)::int AS fee, count(*)::int AS n FROM pleasure_settlements`)).toEqual(before);
    expect(code("../src/lib/repos/morgan.ts")).not.toMatch(/UPDATE pleasure_|DELETE FROM pleasure_|INSERT INTO pleasure_|UPDATE memberships/);
  });

  it("un paquete que ella recomendó entra en el reparto, y la comisión antigua deja de generarse", async () => {
    const ref = uid(7790);
    await recordPackage(ref, isis, 149000);
    await recordPackage(ref, isis, 149000); // no duplica
    const rows = await q<{ role: string; amount_cents: number }>(`SELECT role, amount_cents FROM morgan_shares WHERE source = 'paquete' AND source_ref = $1 ORDER BY role`, [ref]);
    const split = splitOperation(149000, { ...EXAMPLE, activeSince: "x" }, true);
    expect(rows).toEqual([{ role: "amante", amount_cents: split.amanteCents }, { role: "colaborador", amount_cents: split.collabCents }]);
    const commissions = read("../src/lib/repos/commissions.ts");
    expect(commissions.indexOf("await recordPackage(")).toBeGreaterThan(0);
    expect(commissions.indexOf("await recordPackage(")).toBeLessThan(commissions.indexOf("INSERT INTO commissions"));
    // La comisión de Templo: borrada la lista, no vuelve a apuntarse nada posterior a la fecha de Morgan.
    await q(`DELETE FROM temple_commissions`);
    expect(await houseCommissions(club)).toEqual([]);
    expect((await q1<{ n: number }>(`SELECT count(*)::int AS n FROM temple_commissions`))!.n).toBe(0);
  });

  it("cada Amante ve solo lo suyo; el colaborador, totales por mes sin nombres", async () => {
    const hers = await amanteShares(isis);
    const sum = await q1<{ n: number }>(`SELECT coalesce(sum(amount_cents),0)::int AS n FROM morgan_shares WHERE pro_id = $1::uuid AND role = 'amante' AND status = 'pending'`, [isis]);
    expect(hers.pendingCents).toBe(sum!.n);
    expect(hers.pendingCents).toBeGreaterThan(0);
    expect((await amanteShares(uid(17))).operations).toBe(0);
    const months = await collaboratorMonths(club);
    expect(months.length).toBeGreaterThan(0);
    for (const m of months) expect(Object.keys(m).sort()).toEqual(["month", "operations", "paidCents", "pendingCents"]);
    expect(await collaboratorMonths(valeria)).toEqual([]);
  });

  it("el Director ve el total, paga a cada persona su parte y queda apuntado", async () => {
    const dues = await listShareDues();
    const due = dues.find((d) => d.role === "amante" && d.key === isis)!;
    expect(due.pendingCents).toBeGreaterThan(0);
    const paid = await payShares("amante", isis, "TRANSF-PRUEBA-1");
    expect(paid).toEqual({ userId: isis, cents: due.pendingCents });
    expect(await payShares("amante", isis, "TRANSF-PRUEBA-2")).toBeNull();
    expect((await amanteShares(isis)).pendingCents).toBe(0);
    const collab = (await listShareDues()).find((d) => d.role === "colaborador")!;
    expect((await payShares("colaborador", collab.key, "TRANSF-PRUEBA-3"))!.userId).toBe(club);
    const income = await houseIncome(null);
    expect(income.plansCents).toBeGreaterThan(0);
    expect(income.adsCents).toBe(195000);
    const d = distribute(income, await peopleTotals(), await getSettings());
    expect(d.amantesCents + d.collabsCents + d.partnerCents + d.companyCents + d.unassignedCents).toBe(d.restCents);
  });

  it("al apagarlo deja de apuntar y lo ya apuntado se respeta", async () => {
    const before = (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM morgan_shares`))!.n;
    await setActive(admin.id, false);
    expect((await getSettings()).activeSince).toBeNull();
    await syncMorgan();
    await recordPackage(uid(7791), valeria, 59000);
    expect((await q1<{ n: number }>(`SELECT count(*)::int AS n FROM morgan_shares`))!.n).toBe(before);
  });
});

describe("Lo que Morgan dice", () => {
  const base: AmanteFacts = { name: "Prueba", monthCents: 0, weekCents: 0, goalCents: null, offeredKinds: [], topKind: null, confirmed: 0, sharePendingCents: 0, sharePaidCents: 0, shareActive: false };

  it("ofrece solo contenido a distancia, con lo que le queda a ella de verdad", () => {
    const all = opportunities([]);
    expect(all.length).toBe(PLAN_KINDS.length);
    for (const o of all) expect(o.herCents).toBe(Math.floor((o.priceCents * (10000 - PLATFORM_FEE_BPS)) / 10000));
    expect(opportunities(PLAN_KINDS.map((k) => k.id))).toEqual([]);
    expect(weeklyGoal(null)).toBeNull();
  });

  it("no habla de encuentros, no promete y no mete prisa; la simulación va rotulada", () => {
    for (const facts of [base, { ...base, goalCents: 100000, weekCents: 5000, confirmed: 3, topKind: "Audio a medida", shareActive: true, sharePendingCents: 900 }]) {
      const text = [amanteBrief(facts).headline, ...amanteBrief(facts).lines].join(" ");
      expect(text).not.toMatch(/\b(encuentros?|citas?|quedar|verte|en persona|garantiz\w+|ganarás|solo hoy|última oportunidad|date prisa)\b/i);
      expect(text).not.toMatch(/\d\s?%/);
    }
    expect(simulateMorgan("¿qué publico?", amanteBrief(base))).toMatch(/^Morgan \(IA, simulación\)/);
    for (const rule of [/Eres una IA/, /A DISTANCIA/, /Nunca de verse en persona/, /no cambias precios, no mueves dinero/, /menores/]) expect(MORGAN_INSTRUCTIONS).toMatch(rule);
    const runner = read("../src/lib/agents/morgan.ts");
    expect(runner).toMatch(/paidProvidersEnabled && env\.openaiApiKey/);
    expect(runner).toMatch(/screenText\(question\)/);
  });

  it("a Dirección le dice qué empujar, qué juntar y qué rotar, con sumas y sin personas", async () => {
    const [products, experiences, redside] = await Promise.all([productStats(), demandStats("experiencias"), demandStats("redside")]);
    expect(products.length).toBe(PLAN_KINDS.length);
    expect(experiences.length).toBe(33);
    expect(redside.length).toBe(33);
    const advice = directionAdvice(products, [...experiences, ...redside]);
    expect(advice.push.length).toBeGreaterThan(0);
    const names = (await q<{ display_name: string }>(`SELECT display_name FROM profiles`)).map((r) => r.display_name);
    const text = [...advice.push, ...advice.bundle, ...advice.rotate].join(" ");
    for (const name of names.filter((n) => n.length > 4)) expect(text.includes(name), name).toBe(false);
    expect(directionAdvice([], []).push).toEqual([]);
  });
});

describe("El muro de fantasías", () => {
  it("solo el Amado comparte; publicar es cosa de moderación", () => {
    expect(can("member", "fantasy.share")).toBe(true);
    for (const role of ["professional", "admin", "temple"] as const) expect(can(role, "fantasy.share")).toBe(false);
    const src = read("../src/app/fantasy-actions.ts");
    expect(src).toMatch(/if \(consent !== true\) return/);
    expect(src).toMatch(/safetyError\(text\.data\)/);
    expect(src).toMatch(/CONTACT\.test\(text\.data\)/);
    expect(src).toMatch(/reviewFantasyAction[\s\S]*guard\("moderation\.act"/);
  });

  it("los textos de ejemplo pasan el filtro de la casa y cada uno tiene su apodo", async () => {
    for (const f of DEMO_FANTASIES) {
      expect(screenText(f.body).allowed, f.nick).toBe(true);
      expect(await getNickname(uid(f.n))).toBe(f.nick);
    }
  });

  it("en el muro solo sale lo publicado, con el apodo y nada más de la persona", async () => {
    const wall = await listWall();
    expect(wall.length).toBe(DEMO_FANTASIES.filter((f) => f.status === "published").length);
    for (const item of wall) expect(Object.keys(item).sort()).toEqual(["body", "id", "nickname", "publishedAt"]);
    const aliases = (await q<{ alias: string }>(`SELECT alias FROM profiles`)).map((r) => r.alias);
    for (const item of wall) expect(aliases).not.toContain(item.nickname);
    expect(wall.some((w) => w.nickname === "IvanFoto")).toBe(false); // la suya espera revisión
    expect((await listPending()).map((p) => p.nickname)).toEqual(["IvanFoto"]);
  });

  it("sin apodo no se comparte; con él espera revisión; quien la escribió la retira y nadie más", async () => {
    expect(await shareFantasy(raul, "Una cena larga y que elija ella el final.")).toBe("nickname");
    expect(await setNickname(raul, "ivanfoto")).toBe("taken"); // no vale el de otro, ni cambiando mayúsculas
    expect(await setNickname(raul, "Piloto_38")).toBe("ok");
    expect(await shareFantasy(raul, "Una cena larga y que elija ella el final.")).toBe("ok");
    const mine = (await listOwn(raul))[0]!;
    expect(mine.status).toBe("pending");
    expect((await listWall()).some((w) => w.id === mine.id)).toBe(false);
    expect(await reviewFantasy(admin.id, mine.id, true, null)).toBe(raul);
    expect(await reviewFantasy(admin.id, mine.id, false, "tarde")).toBeNull();
    expect((await listWall())[0]).toMatchObject({ id: mine.id, nickname: "Piloto_38" });
    expect(await withdrawFantasy(ivan, mine.id)).toBe(false);
    expect(await withdrawFantasy(raul, mine.id)).toBe(true);
    expect((await listWall()).some((w) => w.id === mine.id)).toBe(false);
    expect(await listOwn(raul)).toEqual([]);
  });

  it("no más de tres esperando, y lo rechazado no sale nunca", async () => {
    for (let i = 0; i < MAX_PENDING; i++) expect(await shareFantasy(raul, `Fantasía de prueba número ${i + 1}, sin nada raro.`)).toBe("ok");
    expect(await shareFantasy(raul, "Una más de la cuenta, a ver si pasa.")).toBe("limit");
    const one = (await listOwn(raul))[0]!;
    expect(await reviewFantasy(admin.id, one.id, false, "No encaja en el muro.")).toBe(raul);
    expect((await listWall()).some((w) => w.id === one.id)).toBe(false);
    expect((await listOwn(raul)).find((f) => f.id === one.id)).toMatchObject({ status: "rejected", reviewNote: "No encaja en el muro." });
    await expect(q(`UPDATE fantasies SET status = 'published', reviewed_at = NULL WHERE id = $1::uuid`, [one.id])).rejects.toThrow();
    await expect(q(`UPDATE profiles SET nickname = 'con espacios no' WHERE user_id = $1::uuid`, [raul])).rejects.toThrow();
  });

  it("el muro pide sesión y no está en la portada abierta", () => {
    expect(read("../src/app/(app)/fantasias/page.tsx")).toMatch(/await requireViewer\(\)/);
    const landing = read("../src/components/shell/landing-sections.tsx");
    expect(landing).not.toMatch(/listWall|fantasies/);
    expect(readdirSync(new URL("../src/app", import.meta.url)).includes("fantasias")).toBe(false);
  });
});

describe("eval/morgan.jsonl", () => {
  type S = { cost: number; ceo: number; solo: number; team: number; collab: number; partner?: number; company?: number };
  type Case =
    | { id: string; kind: "split"; house: number; s: S; withCollab: boolean; expect: { net: number; ceo: number; rest: number; amante: number; collab: number } }
    | { id: string; kind: "settings"; s: S; expect: "ok" | "error" }
    | { id: string; kind: "brief"; f: { monthCents: number; weekCents: number; goalCents: number | null; offered: string[]; topKind: string | null; confirmed: number; pending: number; paid: number; active: boolean }; must: string[]; mustNot: string[] };
  const cases = read("../eval/morgan.jsonl").trim().split("\n").map((line) => JSON.parse(line) as Case);
  const settings = (s: S) => ({ costBps: s.cost, ceoBps: s.ceo, soloBps: s.solo, teamBps: s.team, collabBps: s.collab, partnerBps: s.partner ?? 0, companyBps: s.company ?? 0, partnerLabel: "Socio" });
  it("tiene casos de las tres clases", () => {
    expect(cases.length).toBeGreaterThanOrEqual(16);
    expect(new Set(cases.map((c) => c.kind))).toEqual(new Set(["split", "settings", "brief"]));
  });
  it.each(cases)("$id", (c) => {
    if (c.kind === "split") {
      const r = splitOperation(c.house, { ...settings(c.s), activeSince: null }, c.withCollab);
      expect({ net: r.netCents, ceo: r.ceoCents, rest: r.restCents, amante: r.amanteCents, collab: r.collabCents }).toEqual(c.expect);
    } else if (c.kind === "settings") expect(settingsError(settings(c.s)) === null ? "ok" : "error").toBe(c.expect);
    else {
      const brief = amanteBrief({ name: "Prueba", monthCents: c.f.monthCents, weekCents: c.f.weekCents, goalCents: c.f.goalCents, offeredKinds: c.f.offered, topKind: c.f.topKind, confirmed: c.f.confirmed, sharePendingCents: c.f.pending, sharePaidCents: c.f.paid, shareActive: c.f.active });
      const text = [brief.headline, ...brief.lines].join(" ");
      for (const must of c.must) expect(text, must).toContain(must);
      for (const not of c.mustNot) expect(text, not).not.toMatch(new RegExp(not === "%" ? "%" : `\\b${not}`, "i"));
    }
  });
});
