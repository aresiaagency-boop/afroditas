import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { can } from "@/lib/auth/rbac";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, DEMO_PALACE, uid } from "@/lib/db/seed";
import { sessionSecret } from "@/lib/env";
import { REDSIDE_IDS } from "@/lib/redside/catalog";
import { FILMING_GUIDE, GATE, KEY_OPENS, NO_PRICE_NOTE, palaceGuide, PIECE_GUIDE, SALA_HINT, SALA_NAME, SALAS, STORAGE_NOTE, WELCOME, type GuideState } from "@/lib/redside/palace";
import { REDSIDE_SCENES, sceneFor } from "@/lib/redside/scenes";
import { acceptRedoor, setUltravip } from "@/lib/repos/redoor";
import {
  askAllMedia, decideMediaRequest, decidePermit, endPermit, getConvention, giftMedia, grantMedia, listAllRedMedia, listAppearances, listOwnMedia, listPermits,
  moderateMedia, redStorageConnected, renameMedia, requestPermit, revokeConvention, revokeGrant, saveRecording, signConvention, vaultAudience, visibleMedia, withdrawMedia,
} from "@/lib/repos/redvault";
import { sha256Hex } from "@/lib/security/agreement";
import { buildConvention, CONVENTION_CLAUSES, verifyConvention } from "@/lib/security/convention";
import { screenText } from "@/lib/security/safety";

// Personas de la demostración (datos ficticios): ver src/lib/db/seed.ts.
const adrian = DEMO.member; // Amado con El Portal Rojo, match con Isis
const leo = uid(51); // Amado con El Portal Rojo, match con Valeria
const mateo = uid(52); // Amado con Oro: sin El Portal Rojo
const valeria = DEMO.pro;
const isis = uid(11);
const dita = uid(14); // Amante que ha cruzado la puerta y aún no ha firmado el convenio
const MONEY = /€|\beuros?\b|\bprecio de\b|\btarifa de\b|\bcuesta \d/i;
const take = { title: "Toma de prueba", persona: "La reina", practiceId: "reina-sentada", durationS: 42, bytes: 1_200_000, mime: "video/webm", sha256: "a".repeat(64) };

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("Los guiones de rol de las 33 Redside", () => {
  it("hay un guion para cada práctica, y ninguno de más", () => {
    expect(Object.keys(REDSIDE_SCENES).sort()).toEqual([...REDSIDE_IDS].sort());
    for (const id of REDSIDE_IDS) expect(sceneFor(id)).not.toBeNull();
    expect(sceneFor("no-existe")).toBeNull();
  });

  it("cada guion tiene personaje, frase de entrada, escena y rodaje, pasa el filtro y no habla de dinero", () => {
    for (const [id, sc] of Object.entries(REDSIDE_SCENES)) {
      for (const text of [sc.persona, sc.opening, sc.script, sc.shot]) {
        expect(text.length, id).toBeGreaterThan(8);
        expect(screenText(text).allowed, `${id}: ${text}`).toBe(true);
        expect(text, id).not.toMatch(MONEY);
      }
      expect(new Set(Object.values(REDSIDE_SCENES).map((x) => x.opening)).size).toBe(33);
    }
  });
});

describe("Los textos del palacio", () => {
  const all = [
    ...Object.values(SALA_NAME),
    ...Object.values(SALA_HINT).flatMap((h) => Object.values(h)),
    ...Object.values(GATE).flatMap((g) => Object.values(g)),
    ...Object.values(WELCOME).flat(),
    ...KEY_OPENS.flatMap((k) => [k.title, k.line, ...k.items]),
    ...[...FILMING_GUIDE, ...PIECE_GUIDE].flatMap((b) => [b.title, b.hint, ...b.points]),
    ...CONVENTION_CLAUSES,
    NO_PRICE_NOTE,
    STORAGE_NOTE,
  ];

  it("pasan el filtro de seguridad y no prometen seguridad absoluta", () => {
    for (const text of all) {
      expect(screenText(text).allowed, text).toBe(true);
      expect(text).not.toMatch(/inhackeable|imposible de hackear|100 ?% segur|totalmente segur/i);
    }
  });

  it("no ponen precio a ninguna práctica ni a ninguna grabación", () => {
    for (const text of all) expect(text, text).not.toMatch(MONEY);
    expect(NO_PRICE_NOTE).toContain("no pone precio a ninguna práctica");
  });

  it("seis salas, cada una con su nombre y su pista para cada papel", () => {
    expect(SALAS).toHaveLength(6);
    for (const sala of SALAS) {
      expect(SALA_NAME[sala]).toBeTruthy();
      expect(SALA_HINT[sala].member).toBeTruthy();
      expect(SALA_HINT[sala].professional).toBeTruthy();
    }
  });

  it("la guía de rodaje explica el trípode, la luz y el permiso ante la cámara", () => {
    const text = FILMING_GUIDE.flatMap((b) => [b.title, ...b.points]).join(" ");
    expect(text).toMatch(/trípode/i);
    expect(text).toMatch(/altura de la cadera/);
    expect(text).toMatch(/los dos decís ante la cámara/);
    expect(text).toMatch(/puede retirarla/);
  });

  it("dice la verdad sobre el almacén: hoy no se guardan archivos", () => {
    expect(redStorageConnected()).toBe(false);
    expect(STORAGE_NOTE).toMatch(/no sale de tu teléfono/);
  });
});

describe("eval/palacio.jsonl: el chambelán", () => {
  const base: GuideState = {
    role: "member", name: "Ana", chosen: 0, partners: 0, proposalsPending: 0, proposalsTotal: 0, agreementsToSign: 0, agreementsInForce: 0,
    conventionSigned: false, permitsPending: 0, permitsLive: 0, pieces: 0, reveal: null, requestsPending: 0,
  };
  const cases = readFileSync(new URL("../eval/palacio.jsonl", import.meta.url), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as { id: string; state: Partial<GuideState>; sala: string; step: number; includes: string });
  for (const c of cases) {
    it(c.id, () => {
      const g = palaceGuide({ ...base, ...c.state });
      expect(g.sala).toBe(c.sala);
      expect(g.step).toBe(c.step);
      expect(g.say).toContain(c.includes);
      expect(screenText(g.say).allowed).toBe(true);
      expect(g.say).not.toMatch(MONEY);
    });
  }
  it("cubre los dos papeles", () => expect(new Set(cases.map((c) => c.state.role))).toEqual(new Set(["member", "professional"])));
});

describe("El convenio de La Bóveda Roja", () => {
  it("el texto dice que ella decide, que solo ella regala y que puede retirarlo cuando quiera", () => {
    const doc = buildConvention({ id: "x", createdAt: "2026-12-07T00:00:00.000Z", proAlias: "valeria.noir" });
    expect(doc).toMatch(/Solo puedo abrirla a un Amado con el que tenga match/);
    expect(doc).toMatch(/Quién lo regala: solo yo/);
    expect(doc).toMatch(/puedo retirar cualquier pieza, o este convenio entero, cuando quiera/);
    expect(doc).toMatch(/su archivo se borra/);
    expect(doc).toMatch(/grabar no se cobra ni se paga/);
    expect(doc).not.toMatch(/no podr[áé] (borrar|retirar)|irrevocable|para siempre|a perpetuidad/i);
  });

  it("los convenios de la demostración están firmados y su huella se comprueba", async () => {
    for (const pro of [valeria, isis]) {
      const c = await getConvention(pro);
      expect(c).not.toBeNull();
      expect(c!.documentSha256).toBe(sha256Hex(c!.document));
      expect(c!.check).toEqual({ document: true, signature: true, seal: true, intact: true });
    }
  });

  it("si alguien toca el texto, la firma o el sello, se nota", async () => {
    const c = (await getConvention(valeria))!;
    const row = (await q1<{ seal: string }>(`SELECT seal FROM red_conventions WHERE id = $1::uuid`, [c.id]))!;
    const rec = { document: c.document, documentSha256: c.documentSha256, proId: valeria, signedAt: c.signedAt, signature: c.signature, seal: row.seal };
    expect(verifyConvention(rec, sessionSecret()).intact).toBe(true);
    expect(verifyConvention({ ...rec, document: rec.document.replace("solo yo", "la casa") }, sessionSecret()).document).toBe(false);
    expect(verifyConvention({ ...rec, proId: isis }, sessionSecret()).signature).toBe(false);
    expect(verifyConvention({ ...rec, seal: "0".repeat(64) }, sessionSecret()).seal).toBe(false);
  });

  it("solo firma una Amante dentro de El Portal Rojo; firmar dos veces no crea dos convenios", async () => {
    expect(await signConvention(adrian)).toBe(false);
    expect(await signConvention(DEMO.admin)).toBe(false);
    await acceptRedoor(dita);
    expect(await getConvention(dita)).toBeNull();
    expect(await signConvention(dita)).toBe(true);
    expect(await signConvention(dita)).toBe(true);
    expect((await q(`SELECT 1 FROM red_conventions WHERE pro_id = $1::uuid`, [dita])).length).toBe(1);
    expect((await getConvention(dita))!.check.intact).toBe(true);
  });
});

describe("La cámara: él pide, ella concede", () => {
  let permitId = "";

  it("solo se pide a una Amante con match dentro del palacio, y con su convenio firmado", async () => {
    expect(await requestPermit(mateo, "valeria.noir", 6)).toEqual({ ok: false, reason: "partner" }); // sin El Portal Rojo
    expect(await requestPermit(adrian, "valeria.noir", 6)).toEqual({ ok: false, reason: "partner" }); // sin match
    expect(await requestPermit(adrian, "no.existe", 6)).toEqual({ ok: false, reason: "partner" });
    const res = await requestPermit(adrian, "isis.dorada", 6);
    expect(res.ok).toBe(true);
    if (res.ok) permitId = res.id;
    // Uno abierto por pareja: nada de insistir.
    expect(await requestPermit(adrian, "isis.dorada", 2)).toEqual({ ok: false, reason: "open" });
  });

  it("mientras ella no conceda, no se graba nada", async () => {
    expect(await saveRecording(adrian, { ...take, permitId })).toEqual({ ok: false, reason: "permit" });
    expect(await saveRecording(isis, { ...take, permitId })).toEqual({ ok: false, reason: "permit" });
  });

  it("decide solo la Amante a la que va dirigido", async () => {
    expect(await decidePermit(valeria, permitId, true)).toEqual({ ok: false });
    expect(await decidePermit(adrian, permitId, true)).toEqual({ ok: false });
    expect(await decidePermit(isis, permitId, true)).toEqual({ ok: true, memberId: adrian });
    const mine = (await listPermits(adrian)).find((p) => p.id === permitId)!;
    expect(mine.status).toBe("granted");
    expect(new Date(mine.expiresAt!).getTime()).toBeGreaterThan(Date.now() + 5 * 3_600_000);
    // Nadie ajeno ve el permiso.
    expect((await listPermits(leo)).some((p) => p.id === permitId)).toBe(false);
  });

  it("con el permiso graba cualquiera de los dos; la pieza es de ella y él no la ve hasta que se la abra", async () => {
    expect(await saveRecording(leo, { ...take, permitId })).toEqual({ ok: false, reason: "permit" }); // un tercero
    expect(await saveRecording(adrian, { ...take, permitId, practiceId: "no-existe" })).toEqual({ ok: false, reason: "practice" });
    const res = await saveRecording(adrian, { ...take, permitId });
    expect(res).toMatchObject({ ok: true, proId: isis, memberId: adrian });
    if (!res.ok) return;
    expect((await listOwnMedia(isis)).find((m) => m.id === res.id)).toMatchObject({ title: take.title, withAlias: "adrian.m", hasFile: false });
    expect((await visibleMedia(adrian)).some((m) => m.id === res.id)).toBe(false);
    expect((await listAppearances(adrian)).find((m) => m.id === res.id)).toMatchObject({ opened: false, proAlias: "isis.dorada" });
  });

  it("un permiso caducado o cerrado ya no sirve", async () => {
    await q(`UPDATE red_camera_permits SET expires_at = now() - interval '1 minute' WHERE id = $1::uuid`, [permitId]);
    expect(await saveRecording(adrian, { ...take, permitId })).toEqual({ ok: false, reason: "permit" });
    expect((await listPermits(adrian)).find((p) => p.id === permitId)!.status).toBe("ended");
    // Cerrado el anterior, puede volver a pedirla; y cualquiera de los dos la apaga.
    const again = await requestPermit(adrian, "isis.dorada", 2);
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    expect(await endPermit(leo, again.id)).toEqual({ ok: false });
    expect(await endPermit(adrian, again.id)).toEqual({ ok: true, otherId: isis });
  });

  it("a solas solo graba una Amante, y con su convenio firmado", async () => {
    expect(await saveRecording(adrian, { ...take, permitId: null })).toEqual({ ok: false, reason: "permit" });
    expect(await saveRecording(DEMO.admin, { ...take, permitId: null })).toEqual({ ok: false, reason: "permit" });
    const noConvention = uid(17); // Rosa: ni ha cruzado la puerta ni ha firmado
    await acceptRedoor(noConvention);
    expect(await saveRecording(noConvention, { ...take, permitId: null })).toEqual({ ok: false, reason: "convention" });
    expect(await saveRecording(valeria, { ...take, permitId: null, title: "A solas" })).toMatchObject({ ok: true, proId: valeria, memberId: null });
  });
});

describe("La Bóveda Roja: quién ve qué y cuánto tiempo", () => {
  it("un Amado ve solo lo que ella le ha abierto, y con fecha de cierre", async () => {
    const mine = await visibleMedia(adrian);
    expect(mine.map((m) => m.id)).toEqual([DEMO_PALACE.isisSolo]);
    expect(new Date(mine[0]!.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect((await visibleMedia(leo)).map((m) => m.id)).toEqual([DEMO_PALACE.valeriaSolo]);
    expect(await visibleMedia(mateo)).toEqual([]);
    expect(await visibleMedia(valeria)).toEqual([]);
  });

  it("ella solo puede abrir sus propias piezas, y solo a un Amado con match dentro del palacio", async () => {
    expect((await vaultAudience(valeria)).map((p) => p.alias)).toEqual(["leo.park"]);
    expect(await grantMedia(valeria, DEMO_PALACE.isisSolo, "leo.park", 7)).toEqual({ ok: false }); // pieza de otra
    expect(await grantMedia(valeria, DEMO_PALACE.valeriaClosed, "adrian.m", 7)).toEqual({ ok: false }); // sin match
    expect(await grantMedia(valeria, DEMO_PALACE.valeriaClosed, "mateo_bcn", 7)).toEqual({ ok: false }); // sin El Portal Rojo
    expect(await grantMedia(leo, DEMO_PALACE.valeriaClosed, "leo.park", 7)).toEqual({ ok: false }); // él no se abre nada
    expect(await grantMedia(valeria, DEMO_PALACE.valeriaClosed, "leo.park", 3)).toEqual({ ok: true, viewerId: leo });
    expect((await visibleMedia(leo)).map((m) => m.id).sort()).toEqual([DEMO_PALACE.valeriaSolo, DEMO_PALACE.valeriaClosed].sort());
  });

  it("al llegar la fecha de cierre deja de verse, y ella puede cerrarlo antes", async () => {
    await q(`UPDATE red_media_grants SET expires_at = now() - interval '1 minute' WHERE media_id = $1::uuid AND viewer_id = $2::uuid`, [DEMO_PALACE.valeriaClosed, leo]);
    expect((await visibleMedia(leo)).map((m) => m.id)).toEqual([DEMO_PALACE.valeriaSolo]);
    expect(await revokeGrant(isis, DEMO_PALACE.valeriaSolo, "leo.park")).toBe(false); // otra Amante no cierra lo de Valeria
    expect(await revokeGrant(valeria, DEMO_PALACE.valeriaSolo, "leo.park")).toBe(true);
    expect(await visibleMedia(leo)).toEqual([]);
    expect(await grantMedia(valeria, DEMO_PALACE.valeriaSolo, "leo.park", 7)).toEqual({ ok: true, viewerId: leo });
  });

  it("sin El Portal Rojo activo no se ve nada, ni lo regalado", async () => {
    expect(await giftMedia(isis, DEMO_PALACE.isisSolo, "adrian.m")).toEqual({ ok: true, viewerId: adrian });
    expect((await visibleMedia(adrian))[0]).toMatchObject({ id: DEMO_PALACE.isisSolo, gifted: true });
    await setUltravip(adrian, null);
    expect(await visibleMedia(adrian)).toEqual([]);
    await setUltravip(adrian, 30);
    expect((await visibleMedia(adrian)).map((m) => m.id)).toEqual([DEMO_PALACE.isisSolo]);
  });

  it("regalar: solo ella, y solo a quien ya tiene la pieza abierta", async () => {
    expect(await giftMedia(valeria, DEMO_PALACE.isisSolo, "adrian.m")).toEqual({ ok: false });
    expect(await giftMedia(adrian, DEMO_PALACE.isisSolo, "adrian.m")).toEqual({ ok: false });
    expect(await giftMedia(valeria, DEMO_PALACE.valeriaClosed, "leo.park")).toEqual({ ok: false }); // su acceso caducó
  });

  it("«regálame todo lo nuestro»: lo pide él, lo decide ella, y solo alcanza a las piezas en las que él aparece", async () => {
    expect(await askAllMedia(adrian, "valeria.noir")).toEqual({ ok: false, reason: "partner" });
    const ask = await askAllMedia(adrian, "isis.dorada");
    expect(ask).toEqual({ ok: true, proId: isis });
    expect(await askAllMedia(adrian, "isis.dorada")).toEqual({ ok: false, reason: "open" });
    const req = (await q1<{ id: string }>(`SELECT id FROM red_media_requests WHERE member_id = $1::uuid AND status = 'pending'`, [adrian]))!;
    expect(await decideMediaRequest(valeria, req.id, true)).toEqual({ ok: false });
    expect(await decideMediaRequest(adrian, req.id, true)).toEqual({ ok: false });
    const done = await decideMediaRequest(isis, req.id, true);
    expect(done).toEqual({ ok: true, memberId: adrian, pieces: 1 }); // la toma que grabaron juntos
    const mine = await visibleMedia(adrian);
    expect(mine.find((m) => m.appears)).toMatchObject({ title: take.title, gifted: true });
  });
});

describe("Retirar: quien aparece en una pieza la quita cuando quiere", () => {
  it("un tercero no puede; el Amado que aparece, sí, y deja de verse para todos", async () => {
    const piece = (await listAppearances(adrian))[0]!;
    expect(await withdrawMedia(leo, piece.id)).toEqual({ ok: false });
    expect(await withdrawMedia(valeria, piece.id)).toEqual({ ok: false });
    expect(await withdrawMedia(adrian, piece.id)).toEqual({ ok: true, otherId: isis });
    expect((await visibleMedia(adrian)).some((m) => m.id === piece.id)).toBe(false);
    expect((await listOwnMedia(isis)).some((m) => m.id === piece.id)).toBe(false);
    expect(await listAppearances(adrian)).toEqual([]);
    expect((await q(`SELECT 1 FROM red_media_grants WHERE media_id = $1::uuid`, [piece.id])).length).toBe(0);
    expect(await withdrawMedia(adrian, piece.id)).toEqual({ ok: false });
  });

  it("dirección oculta con motivo, restaura y borra, pero no devuelve a la vista lo que su dueña retiró", async () => {
    expect((await moderateMedia(DEMO_PALACE.isisSolo, "hide", "Revisión")).ok).toBe(true);
    expect(await visibleMedia(adrian)).toEqual([]);
    expect((await listOwnMedia(isis)).find((m) => m.id === DEMO_PALACE.isisSolo)).toMatchObject({ status: "hidden", hiddenReason: "Revisión" });
    expect(await grantMedia(isis, DEMO_PALACE.isisSolo, "adrian.m", 7)).toEqual({ ok: false }); // oculta: no se abre
    expect((await moderateMedia(DEMO_PALACE.isisSolo, "restore")).ok).toBe(true);
    expect((await visibleMedia(adrian)).map((m) => m.id)).toEqual([DEMO_PALACE.isisSolo]);
    expect(await renameMedia(DEMO_PALACE.isisSolo, "Hielo y fuego")).toBe(true);

    expect(await withdrawMedia(isis, DEMO_PALACE.isisSolo)).toEqual({ ok: true, otherId: null });
    expect((await moderateMedia(DEMO_PALACE.isisSolo, "restore")).ok).toBe(false);
    expect(await renameMedia(DEMO_PALACE.isisSolo, "Otro título")).toBe(false);
    expect((await listAllRedMedia()).find((m) => m.id === DEMO_PALACE.isisSolo)!.status).toBe("withdrawn");
    expect((await moderateMedia(DEMO_PALACE.isisSolo, "delete")).ok).toBe(true);
    expect((await listAllRedMedia()).some((m) => m.id === DEMO_PALACE.isisSolo)).toBe(false);
  });

  it("retirar el convenio retira todas sus piezas y cierra sus permisos de cámara", async () => {
    expect((await listPermits(valeria)).some((p) => p.id === DEMO_PALACE.leoPermit && p.status === "pending")).toBe(true);
    expect((await listOwnMedia(valeria)).length).toBeGreaterThanOrEqual(2);
    expect(await revokeConvention(leo)).toBe(false);
    expect(await revokeConvention(valeria)).toBe(true);
    expect(await getConvention(valeria)).toBeNull();
    expect(await listOwnMedia(valeria)).toEqual([]);
    expect(await visibleMedia(leo)).toEqual([]);
    expect((await listPermits(valeria)).find((p) => p.id === DEMO_PALACE.leoPermit)!.status).toBe("ended");
    expect(await saveRecording(valeria, { ...take, permitId: null })).toEqual({ ok: false, reason: "convention" });
    expect(await requestPermit(leo, "valeria.noir", 6)).toEqual({ ok: false, reason: "convention" });
  });
});

describe("Permisos y forma del sistema", () => {
  it("cada papel tiene lo suyo y nada más", () => {
    expect(can("professional", "redvault.manage")).toBe(true);
    expect(can("member", "redvault.manage")).toBe(false);
    expect(can("admin", "redvault.manage")).toBe(false);
    expect(can("member", "redvault.request")).toBe(true);
    expect(can("professional", "redvault.request")).toBe(false);
    expect(can("member", "redvault.record")).toBe(true);
    expect(can("professional", "redvault.record")).toBe(true);
    expect(can("admin", "redvault.record")).toBe(false);
    expect(can("admin", "redvault.moderate")).toBe(true);
    expect(can("professional", "redvault.moderate")).toBe(false);
  });

  it("todas las acciones del palacio pasan por el permiso, y las de dentro además por el pase", () => {
    const src = readFileSync(new URL("../src/app/palace-actions.ts", import.meta.url), "utf8");
    const actions = src.split(/\nexport async function /).slice(1);
    expect(actions.length).toBeGreaterThanOrEqual(14);
    for (const body of actions) {
      const name = body.slice(0, body.indexOf("("));
      if (name === "leavePalace") continue;
      expect(/await (palace|guard)\("redvault\.[a-z]+"/.test(body.slice(0, 400)), name).toBe(true);
    }
    expect(src).toMatch(/hasPortalPass\(v\.id\)/);
    // Las acciones antiguas de El Portal Rojo también piden el pase.
    const old = readFileSync(new URL("../src/app/redoor-actions.ts", import.meta.url), "utf8");
    expect(old.match(/hasPortalPass\(v\.id\)/g)!.length).toBeGreaterThanOrEqual(5);
  });

  it("las tablas del palacio no guardan precios", async () => {
    const cols = await q<{ table_name: string; column_name: string }>(`SELECT table_name, column_name FROM information_schema.columns WHERE table_name LIKE 'red\\_%'`);
    expect(cols.length).toBeGreaterThan(20);
    for (const c of cols) expect(`${c.table_name}.${c.column_name}`).not.toMatch(/price|precio|amount|cents|fee|tarifa/);
  });

  it("no existe forma de impedir que la Amante retire su material", () => {
    const repo = readFileSync(new URL("../src/lib/repos/redvault.ts", import.meta.url), "utf8");
    // Retirar una pieza solo comprueba quién aparece en ella: ni estado de convenio, ni permiso de dirección.
    const withdraw = repo.slice(repo.indexOf("export async function withdrawMedia"), repo.indexOf("/* ── «Regálame"));
    expect(withdraw).toMatch(/pro_id = \$2::uuid OR member_id = \$2::uuid/);
    expect(withdraw).not.toMatch(/admin|convention|locked|bloque/i);
  });
});
