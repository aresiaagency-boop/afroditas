import { beforeAll, describe, expect, it } from "vitest";
import { can } from "@/lib/auth/rbac";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, DEMO_REDOOR, uid } from "@/lib/db/seed";
import { sessionSecret } from "@/lib/env";
import { EXPERIENCE_IDS } from "@/lib/experiences/catalog";
import { getRedside, REDSIDE, REDSIDE_COUNT, REDSIDE_EXCLUDED, REDSIDE_IDS, redsideIndex } from "@/lib/redside/catalog";
import { cupidAdvise } from "@/lib/redside/cupid";
import {
  acceptRedoor, createProposal, decideProposal, getAgreement, getRedsideChoices, leaveRedoor, listProposals, redoorAccess, redoorPartners,
  revokeAgreement, setRedsideChoice, setUltravip, signAgreement, withdrawProposal,
} from "@/lib/repos/redoor";
import { buildAgreement, sealFor, sha256Hex, signatureFor, verifyAgreement } from "@/lib/security/agreement";
import { screenText } from "@/lib/security/safety";

// Personas de la demostración (datos ficticios): ver src/lib/db/seed.ts.
const adrian = DEMO.member; // Amado ULTRAVIP, match con Isis
const leo = uid(51); // Amado ULTRAVIP, match con Valeria
const mateo = uid(52); // Amado sin ULTRAVIP
const valeria = DEMO.pro;
const isis = uid(11);
const MONEY = /€|\beuros?\b|\bprecio de\b|\btarifa de\b|\bcuesta \d/i;

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("Las 33 Redside: catálogo", () => {
  it("son 33, con identificadores únicos que no chocan con las 33 experiencias", () => {
    expect(REDSIDE).toHaveLength(REDSIDE_COUNT);
    expect(new Set(REDSIDE_IDS).size).toBe(33);
    expect(new Set(REDSIDE.map((x) => x.name)).size).toBe(33);
    for (const id of REDSIDE_IDS) {
      expect(id).toMatch(/^[a-z0-9-]{3,40}$/);
      expect(EXPERIENCE_IDS).not.toContain(id);
    }
  });

  it("se reparten entre las cuatro diosas: 8, 8, 9 y 8", () => {
    const count = (u: string) => REDSIDE.filter((x) => x.universe === u).length;
    expect([count("venus"), count("hathor"), count("ishtar"), count("aphrodite")]).toEqual([8, 8, 9, 8]);
  });

  it("todo el texto pasa el filtro de seguridad", () => {
    for (const x of REDSIDE) {
      expect(x.name.length, `${x.id}: sin nombre`).toBeGreaterThan(4);
      for (const text of [x.name, x.line, x.play, x.root, x.care]) {
        if (text !== x.name) expect(text.length, `${x.id}: texto vacío`).toBeGreaterThan(12);
        expect(screenText(text), `${x.id}: «${text.slice(0, 60)}»`).toEqual({ allowed: true });
      }
    }
    for (const [what, why] of REDSIDE_EXCLUDED) expect(screenText(`${what} ${why}`)).toEqual({ allowed: true });
  });

  it("el origen dice siempre si es hecho, leyenda o inspiración, y cada práctica trae sus cuidados", () => {
    for (const x of REDSIDE) {
      expect(x.root, x.id).toMatch(/^(Hecho|Leyenda|Inspiración): /);
      expect(x.care.length, x.id).toBeGreaterThan(40);
    }
  });

  it("ninguna práctica lleva precio: el índice mide exigencia, de 20 a 100", () => {
    for (const x of REDSIDE) {
      expect(`${x.name} ${x.line} ${x.play} ${x.care}`, x.id).not.toMatch(MONEY);
      expect(redsideIndex(x)).toBeGreaterThanOrEqual(20);
      expect(redsideIndex(x)).toBeLessThanOrEqual(100);
    }
    expect(redsideIndex(getRedside("sado-a-medida")!)).toBeGreaterThan(redsideIndex(getRedside("a-sus-pies")!));
  });

  it("lo excluido no aparece como práctica", () => {
    const all = REDSIDE.map((x) => `${x.name} ${x.line}`).join(" ").toLowerCase();
    for (const banned of ["asfixia", "estrangul", "sangre", "agujas", "heces"]) expect(all).not.toContain(banned);
    // Los poppers solo se nombran para decir que no.
    for (const x of REDSIDE) if (/poppers/i.test(x.care)) expect(x.care).toMatch(/sin poppers/i);
  });
});

describe("Cupido", () => {
  it("en todos los niveles recuerda el acuerdo firmado y su huella SHA-256", () => {
    for (const level of [1, 2, 3, 4, 5]) {
      for (const ultravip of [true, false]) {
        const a = cupidAdvise({ idea: "Me gustaría una cena larga y después un masaje con aceite", level, ultravip });
        expect(a.agreement, `nivel ${level}`).toMatch(/acuerdo/i);
        expect(a.agreement).toContain("SHA-256");
        expect(a.agreement).toMatch(/los dos/);
      }
    }
    expect(cupidAdvise({ idea: "quiero probar el sado con azotes", level: 5, ultravip: true }).agreement).toMatch(/obligatorio/);
  });

  it("nunca habla de dinero ni de citas cerradas", () => {
    for (const level of [1, 2, 3, 4, 5]) {
      const a = cupidAdvise({ idea: "atarme y que ella mande toda la noche", level, ultravip: true });
      const text = [a.focus, a.draft, a.agreement, ...a.questions, ...a.ideas.flatMap((x) => [x.name, x.line, x.why])].join(" ");
      expect(text).not.toMatch(MONEY);
      expect(screenText(text)).toEqual({ allowed: true });
    }
  });

  it("lee la idea: pies, ataduras y sado llevan a su práctica", () => {
    const ids = (idea: string, level: number) => cupidAdvise({ idea, level, ultravip: true }).ideas.map((x) => x.id);
    expect(ids("me vuelven loco sus pies y sus tacones", 3)).toContain("a-sus-pies");
    expect(ids("quiero que me ate con cuerdas", 4)).toContain("cuerdas-del-zigurat");
    expect(ids("azotes y dolor, algo de sado", 5)).toContain("sado-a-medida");
    expect(ids("una cena tranquila para empezar", 1).every((id) => EXPERIENCE_IDS.includes(id))).toBe(true);
  });

  it("sin ULTRAVIP no enseña ninguna práctica de El Portal Rojo y lo dice", () => {
    for (const level of [3, 4, 5]) {
      const a = cupidAdvise({ idea: "sado, cuerdas y lluvia dorada", level, ultravip: false });
      expect(a.locked).toBe(true);
      expect(a.ideas.every((x) => x.source === "experiencias")).toBe(true);
    }
    expect(cupidAdvise({ idea: "un masaje con aceite", level: 2, ultravip: false }).locked).toBe(false);
  });

  it("propone como mucho tres, y siempre lo mismo para la misma idea", () => {
    const a = cupidAdvise({ idea: "espejos, juguetes y que me mire", level: 4, ultravip: true });
    const b = cupidAdvise({ idea: "espejos, juguetes y que me mire", level: 4, ultravip: true });
    expect(a.ideas.length).toBeGreaterThan(0);
    expect(a.ideas.length).toBeLessThanOrEqual(3);
    expect(a).toEqual(b);
  });
});

describe("acuerdo con huella SHA-256", () => {
  const input = {
    id: uid(9990), createdAt: "2026-12-06T10:00:00.000Z", memberAlias: "amado.x", proAlias: "amante.y",
    practices: [{ name: "Hielo y Fuego", line: "Juego de temperatura." }], limits: "Solo espalda.", safeWord: "granada",
  };
  const secret = new TextEncoder().encode("clave-de-prueba");

  it("el mismo texto da la misma huella y una letra distinta la cambia entera", () => {
    const doc = buildAgreement(input);
    expect(sha256Hex(doc)).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex(buildAgreement(input))).toBe(sha256Hex(doc));
    expect(sha256Hex(buildAgreement({ ...input, safeWord: "granado" }))).not.toBe(sha256Hex(doc));
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("el texto dice lo que es: constancia, retirable, sin precio", () => {
    const doc = buildAgreement(input);
    expect(doc).toContain("Palabra de seguridad: «granada»");
    expect(doc).toContain("retirar este acuerdo cuando quiera");
    expect(doc).toContain("No sustituye al consentimiento en el momento");
    expect(doc).toContain("no pone precio, no reserva y no cobra encuentros");
    expect(doc).not.toMatch(MONEY);
  });

  it("detecta un texto, una firma o un sello manipulados", () => {
    const document = buildAgreement(input);
    const documentSha256 = sha256Hex(document);
    const memberSignedAt = "2026-12-06T10:05:00.000Z";
    const proSignedAt = "2026-12-06T10:07:00.000Z";
    const memberSignature = signatureFor(documentSha256, "m", memberSignedAt);
    const proSignature = signatureFor(documentSha256, "p", proSignedAt);
    const good = { document, documentSha256, memberId: "m", proId: "p", memberSignedAt, memberSignature, proSignedAt, proSignature, seal: sealFor(secret, documentSha256, memberSignature, proSignature) };
    expect(verifyAgreement(good, secret)).toEqual({ document: true, member: true, pro: true, seal: true, intact: true });
    expect(verifyAgreement({ ...good, document: document.replace("espalda", "todo") }, secret).intact).toBe(false);
    expect(verifyAgreement({ ...good, memberSignedAt: "2026-12-07T10:05:00.000Z" }, secret).member).toBe(false);
    expect(verifyAgreement({ ...good, memberId: "otro" }, secret).member).toBe(false);
    expect(verifyAgreement(good, new TextEncoder().encode("otra-clave")).seal).toBe(false);
    // A medio firmar no hay sello, y eso no es un fallo.
    expect(verifyAgreement({ ...good, memberSignedAt: null, memberSignature: null, seal: null }, secret)).toEqual({ document: true, member: null, pro: true, seal: null, intact: true });
  });
});

describe("El Portal Rojo: quien no debe, no puede", () => {
  it("los permisos por rol", () => {
    expect(can("member", "cupid.ask")).toBe(true);
    expect(can("professional", "cupid.ask")).toBe(false);
    expect(can("member", "redoor.propose")).toBe(true);
    expect(can("professional", "redoor.propose")).toBe(false);
    expect(can("professional", "redoor.decide")).toBe(true);
    expect(can("member", "redoor.decide")).toBe(false);
    expect(can("admin", "redoor.enter")).toBe(false);
    expect(can("admin", "membership.manage")).toBe(true);
    expect(can("member", "membership.manage")).toBe(false);
  });

  it("un Amado sin ULTRAVIP tiene la puerta cerrada aunque dé su consentimiento", async () => {
    await acceptRedoor(mateo);
    const access = await redoorAccess(mateo);
    expect(access).toMatchObject({ role: "member", ultravip: false, consent: true, open: false });
    expect(await createProposal(mateo, "valeria.noir", { idea: "", intensity: 3, practiceIds: ["a-sus-pies"] })).toEqual({ ok: false, reason: "closed" });
    await leaveRedoor(mateo);
  });

  it("solo administración concede ULTRAVIP, y solo a un Amado", async () => {
    expect(await setUltravip(valeria, 30)).toBe(false);
    expect(await setUltravip(uid(53), 30)).toBe(true);
    expect((await redoorAccess(uid(53)))?.ultravip).toBe(true);
    expect(await setUltravip(uid(53), null)).toBe(true);
    expect((await redoorAccess(uid(53)))?.ultravip).toBe(false);
  });

  it("una Amante sin edad verificada no puede abrir su Portal Rojo ni aparece para nadie", async () => {
    await q(`UPDATE users SET age_verified_at = NULL WHERE id = $1::uuid`, [isis]);
    expect((await redoorAccess(isis))?.open).toBe(false);
    expect(await redoorPartners({ id: adrian, role: "member" })).toEqual([]);
    await q(`UPDATE users SET age_verified_at = now() WHERE id = $1::uuid`, [isis]);
    expect((await redoorPartners({ id: adrian, role: "member" })).map((p) => p.alias)).toEqual(["isis.dorada"]);
  });

  it("cada parte ve de la otra solo lo que coincide", async () => {
    const mine = await getRedsideChoices(adrian);
    const hers = await getRedsideChoices(isis);
    const [partner] = await redoorPartners({ id: adrian, role: "member" });
    expect(partner!.shared.length).toBeGreaterThan(0);
    for (const id of partner!.shared) {
      expect(mine).toContain(id);
      expect(hers).toContain(id);
    }
    // Lo que ella marca y él no, él no lo ve.
    expect(hers).toContain("papiro-prohibido");
    expect(partner!.shared).not.toContain("papiro-prohibido");
    // Y al revés: ella ve a Adrián solo con las coincidencias.
    const [seenByHer] = await redoorPartners({ id: isis, role: "professional" });
    expect(seenByHer!.alias).toBe("adrian.m");
    expect([...seenByHer!.shared].sort()).toEqual([...partner!.shared].sort());
  });

  it("no se puede proponer sin match, ni prácticas que no coinciden, ni dos veces a la vez", async () => {
    // Adrián no tiene match con Valeria.
    expect(await createProposal(adrian, "valeria.noir", { idea: "", intensity: 3, practiceIds: ["a-sus-pies"] })).toEqual({ ok: false, reason: "partner" });
    // Con Isis sí, pero «papiro-prohibido» solo lo marcó ella.
    expect(await createProposal(adrian, "isis.dorada", { idea: "", intensity: 2, practiceIds: ["papiro-prohibido"] })).toEqual({ ok: false, reason: "practices" });
    expect(await createProposal(adrian, "isis.dorada", { idea: "", intensity: 2, practiceIds: ["no-existe"] })).toEqual({ ok: false, reason: "practices" });
    const first = await createProposal(adrian, "isis.dorada", { idea: "Sin prisa.", intensity: 2, practiceIds: ["a-sus-pies", "adoracion"] });
    expect(first.ok).toBe(true);
    expect(await createProposal(adrian, "isis.dorada", { idea: "", intensity: 2, practiceIds: ["a-sus-pies"] })).toEqual({ ok: false, reason: "open" });
    // Él la retira; otra persona no puede retirarla por él.
    const id = (first as { id: string }).id;
    expect(await withdrawProposal(leo, id)).toBe(false);
    expect(await withdrawProposal(adrian, id)).toBe(true);
    // Retirada, la Amante ya no la ve.
    expect((await listProposals(isis)).some((p) => p.id === id)).toBe(false);
  });

  it("solo decide la Amante a la que va dirigida, y puede aceptar una parte", async () => {
    const id = DEMO_REDOOR.pendingProposal; // de Leo para Valeria
    expect(await decideProposal(isis, id, { accept: false })).toEqual({ ok: false });
    expect(await decideProposal(isis, id, { accept: true, acceptedIds: ["sala-de-espejos"], limits: "", safeWord: "rubí" })).toEqual({ ok: false });
    // Aceptar algo que él no propuso no cuela.
    expect(await decideProposal(valeria, id, { accept: true, acceptedIds: ["sado-a-medida"], limits: "", safeWord: "rubí" })).toEqual({ ok: false });
    const res = await decideProposal(valeria, id, { accept: true, acceptedIds: ["sala-de-espejos", "desnudo-ante-la-reina", "sado-a-medida"], limits: "Sin palabras que humillen.", safeWord: "rubí" });
    expect(res.ok).toBe(true);
    const agreementId = (res as { agreementId: string }).agreementId;
    const forLeo = (await listProposals(leo)).find((p) => p.id === id)!;
    expect(forLeo.status).toBe("accepted");
    expect(forLeo.acceptedIds).toEqual(["sala-de-espejos", "desnudo-ante-la-reina"]);
    expect(forLeo.agreementId).toBe(agreementId);
    // Decidida, ya no se puede volver a decidir.
    expect(await decideProposal(valeria, id, { accept: false })).toEqual({ ok: false });

    const a = (await getAgreement(agreementId, valeria))!;
    expect(a.document).toContain("Sala de Espejos");
    expect(a.document).toContain("Desnudo ante la Reina");
    expect(a.document).not.toContain("Amo por una Noche"); // la que ella no aceptó
    expect(a.document).toContain("«rubí»");
    expect(a.documentSha256).toBe(sha256Hex(a.document));
    expect(a.inForce).toBe(false);
  });

  it("un acuerdo solo lo leen sus dos partes", async () => {
    const id = DEMO_REDOOR.agreement; // Adrián e Isis
    expect(await getAgreement(id, adrian)).not.toBeNull();
    expect(await getAgreement(id, isis)).not.toBeNull();
    for (const outsider of [leo, valeria, mateo, DEMO.admin]) {
      expect(await getAgreement(id, outsider), outsider).toBeNull();
      expect(await signAgreement(id, outsider)).toEqual({ ok: false });
      expect(await revokeAgreement(id, outsider)).toEqual({ ok: false });
    }
  });

  it("vale cuando firman los dos; el sello se comprueba y un cambio en la base se detecta", async () => {
    const id = DEMO_REDOOR.agreement;
    const before = (await getAgreement(id, adrian))!;
    expect(before.proSignature).toMatch(/^[0-9a-f]{64}$/);
    expect(before.memberSignature).toBeNull();
    expect(before.check).toMatchObject({ document: true, pro: true, member: null, seal: null, intact: true });
    expect(before.inForce).toBe(false);

    expect(await signAgreement(id, adrian)).toEqual({ ok: true, otherId: isis, complete: true });
    const signed = (await getAgreement(id, isis))!;
    expect(signed.inForce).toBe(true);
    expect(signed.check).toEqual({ document: true, member: true, pro: true, seal: true, intact: true });
    expect(signed.seal).toBe(sealFor(sessionSecret(), signed.documentSha256, signed.memberSignature!, signed.proSignature!));
    // Firmar otra vez no cambia nada.
    await signAgreement(id, adrian);
    expect((await getAgreement(id, adrian))!.memberSignature).toBe(signed.memberSignature);

    // Alguien toca el texto en la base: la comprobación lo dice.
    await q(`UPDATE redoor_agreements SET document = replace(document, 'granada', 'ninguna') WHERE id = $1::uuid`, [id]);
    expect((await getAgreement(id, adrian))!.check).toMatchObject({ document: false, intact: false });
    await q(`UPDATE redoor_agreements SET document = $2 WHERE id = $1::uuid`, [id, signed.document]);
    expect((await getAgreement(id, adrian))!.check.intact).toBe(true);
  });

  it("cualquiera de los dos lo retira cuando quiere, y retirado ya no se firma", async () => {
    const id = DEMO_REDOOR.agreement;
    expect(await revokeAgreement(id, isis)).toEqual({ ok: true, otherId: adrian });
    const a = (await getAgreement(id, adrian))!;
    expect(a.revokedAt).not.toBeNull();
    expect(a.revokedByMe).toBe(false);
    expect(a.inForce).toBe(false);
    expect(await revokeAgreement(id, adrian)).toEqual({ ok: false });
    // El otro acuerdo, aún sin firmas: retirado no admite firma.
    const other = (await q1<{ id: string }>(`SELECT id FROM redoor_agreements WHERE proposal_id = $1::uuid`, [DEMO_REDOOR.pendingProposal]))!.id;
    expect(await revokeAgreement(other, leo)).toEqual({ ok: true, otherId: valeria });
    expect(await signAgreement(other, valeria)).toEqual({ ok: false });
  });

  it("salir de El Portal Rojo borra las elecciones y cierra las propuestas abiertas", async () => {
    expect(await setRedsideChoice(leo, "no-existe", true)).toBe(false);
    expect(await setRedsideChoice(leo, "cera-tibia", true)).toBe(true);
    expect(await getRedsideChoices(leo)).toContain("cera-tibia");
    await leaveRedoor(leo);
    expect(await getRedsideChoices(leo)).toEqual([]);
    expect((await redoorAccess(leo))?.open).toBe(false);
    expect(await redoorPartners({ id: valeria, role: "professional" })).toEqual([]);
  });
});
