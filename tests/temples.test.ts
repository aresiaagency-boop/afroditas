import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { can } from "@/lib/auth/rbac";
import { PLANS } from "@/lib/billing/plans";
import { getDb, q, q1 } from "@/lib/db";
import { DEMO, DEMO_TEMPLES, uid } from "@/lib/db/seed";
import { cancelMembership, setMembership } from "@/lib/repos/billing";
import { getDirection, MIN_CITY_ANSWERS, WEEKS } from "@/lib/repos/direction";
import {
  affiliateTemple, announcePresence, createHelpRequest, createTemple, createTempleEvent, getPassport, getTemple, handleHelpRequest, listAllTemples, listHelpRequests,
  listTemples, myPresences, removePresence, reviewableTemples, reviewTemple, setReceptionCode, slugify, stampPassport, suspendTemple, templeAccess,
} from "@/lib/repos/temples";
import { amadoTrustForAmante, amanteTrustFor, conformitiesGiven, giveConformity, ownTrust } from "@/lib/repos/trust";
import { screenText } from "@/lib/security/safety";
import { leversFor, type LeverInput } from "@/lib/temples/levers";
import {
  AFFILIATION_CLAUSES, AFFILIATION_VERSION, affiliationHash, affiliationIntact, buildAffiliation, checkPresenceDates, EVENT_RANK_LABEL, eventVisible, madridLocalToIso, madridToday,
  MAX_PRESENCE_DAYS, NETWORK_BY_PLAN, NETWORK_MIN_RANK, passportLevel, POLICE_LINE, seesNetwork, TEMPLE_PERKS,
} from "@/lib/temples/network";
import { amadoTrust, amanteTrust, MIN_REVIEWS, templeTrust, TRUST_EXPLAIN, trustBand } from "@/lib/temples/trust";

// Personas y Templos de la demostración (datos ficticios): ver src/lib/db/seed.ts.
const admin = { id: DEMO.admin, role: "admin" } as const;
const valeria = { id: DEMO.pro, role: "professional" } as const; // Madrid; presencia en el Templo de Venus
const isis = { id: uid(11), role: "professional" } as const; // Barcelona; presencia en Casa Hathor
const ishtar = uid(13);
const cleo = uid(15);
const rosa = { id: uid(17), role: "professional" } as const; // sin ninguna presencia anunciada
const adrian = { id: DEMO.member, role: "member" } as const; // El Portal Rojo; tres sellos
const leo = uid(51);
const mateo = { id: uid(52), role: "member" } as const; // Oro: no ve la red
const santi = { id: uid(53), role: "member" } as const; // Ultra
const hugo = { id: uid(54), role: "member" } as const; // Macho Alfa
const nico = { id: uid(55), role: "member" } as const; // sin paquete
const dario = DEMO_TEMPLES.dario;
const T = DEMO_TEMPLES;

const today = madridToday();
const dayAt = (offset: number) => new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
const src = fileURLToPath(new URL("../src", import.meta.url));
const read = (rel: string) => readFileSync(join(src, rel), "utf8");
const sources = (): Array<[string, string]> => {
  const out: Array<[string, string]> = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx?$/.test(name)) out.push([full.slice(src.length + 1), readFileSync(full, "utf8")]);
    }
  };
  walk(src);
  return out;
};

beforeAll(async () => {
  expect((await getDb()).driver).toBe("pglite-simulation");
});

describe("lo que NO se construye, fijado", () => {
  it("el esquema de Templos no tiene turnos, cuenta de servicios, caja, cuotas, multas ni precios", async () => {
    const tables = ["temples", "temple_presence", "temple_stamps", "temple_events", "conformities", "temple_reviews", "help_requests"];
    const cols = await q<{ table_name: string; column_name: string }>(`SELECT table_name, column_name FROM information_schema.columns WHERE table_name = ANY($1::text[])`, [tables]);
    expect(new Set(cols.map((c) => c.table_name)).size).toBe(tables.length);
    for (const c of cols) {
      expect(`${c.table_name}.${c.column_name}`).not.toMatch(/shift|turno|assign|asign|quota|cuota|fine|multa|fee|price|precio|cents|amount|importe|cash|caja|service|servicio|booking|reserva|revenue|earning|ranking/i);
    }
    // No existe ninguna tabla con esos nombres.
    const all = await q<{ table_name: string }>(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`);
    for (const t of all) expect(t.table_name).not.toMatch(/shift|turno|roster|temple_(staff|quota|fee|fine|cash|service|booking|assign)/i);
  });

  it("ningún encuentro se une a un Templo: no hay con qué contar encuentros por casa", async () => {
    const cols = await q<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_name IN ('encounters','conformities','appointments','earnings','messages','redoor_agreements')`,
    );
    for (const c of cols) expect(`${c.table_name}.${c.column_name}`).not.toMatch(/temple|templo/i);
    // Y el repositorio de Templos no toca encuentros, mensajes, acuerdos, ingresos, agenda ni carta de servicios.
    const repo = read("lib/repos/temples.ts");
    for (const table of ["encounters", "conformities", "messages", "conversations", "redoor_agreements", "redoor_proposals", "earnings", "appointments", "services", "vault_items", "contact_requests"]) {
      expect(repo, `repos/temples.ts no debe leer ${table}`).not.toMatch(new RegExp(`\\b(FROM|JOIN|INTO|UPDATE)\\s+${table}\\b`, "i"));
    }
  });

  it("no existe acción ni función que cree, mueva o borre la presencia de otra persona", () => {
    const writes = sources().flatMap(([file, text]) => [...text.matchAll(/(INSERT INTO|UPDATE|DELETE FROM)\s+temple_presence\b[^`]*/gi)].map((m) => ({ file, sql: m[0] })));
    const inRepo = writes.filter((w) => w.file === "lib/repos/temples.ts");
    // Una sola inserción y un solo borrado en toda la app (además de los datos ficticios), y ningún UPDATE: una presencia no se mueve.
    expect(writes.filter((w) => w.file !== "lib/repos/temples.ts").map((w) => w.file)).toEqual(["lib/db/seed.ts"]);
    expect(inRepo.map((w) => w.sql.split(/\s+/).slice(0, 2).join(" ").toUpperCase())).toEqual(["INSERT INTO", "DELETE FROM"]);
    expect(inRepo[1]!.sql).toMatch(/pro_id = \$2::uuid/);

    // Las dos funciones del repositorio solo las llama la acción, y siempre con la cuenta de la sesión.
    const callers = sources().filter(([file, text]) => file !== "lib/repos/temples.ts" && /\b(announcePresence|removePresence)\(/.test(text)).map(([file]) => file);
    expect(callers).toEqual(["app/temple-actions.ts"]);
    const actions = read("app/temple-actions.ts");
    expect([...actions.matchAll(/\bannouncePresence\(([^,]+),/g)].map((m) => m[1])).toEqual(["v.id"]);
    expect([...actions.matchAll(/\bremovePresence\(([^,]+),/g)].map((m) => m[1])).toEqual(["v.id"]);
    // El formulario no lleva a nadie más: solo Templo y fechas.
    const body = actions.slice(actions.indexOf("export async function announcePresenceAction"), actions.indexOf("export async function removePresenceAction"));
    expect([...body.matchAll(/form\.get\("(\w+)"\)/g)].map((m) => m[1]).sort()).toEqual(["endsOn", "startsOn", "temple"]);
    // Ni administración ni un Amado tienen el permiso.
    expect(can("professional", "temple.presence")).toBe(true);
    expect(can("admin", "temple.presence")).toBe(false);
    expect(can("member", "temple.presence")).toBe(false);
    // Las pantallas de administración no importan nada que escriba una presencia.
    for (const page of ["app/(app)/admin/templos/page.tsx", "app/(app)/admin/direccion/page.tsx", "components/temples/admin-forms.tsx"]) {
      expect(read(page), page).not.toMatch(/announcePresence|removePresence|PresenceForm/);
    }
  });

  it("no hay nada que envíe publicidad o mensajes a los Amados por su cuenta", () => {
    const files = ["app/temple-actions.ts", "lib/repos/temples.ts", "lib/repos/trust.ts", "lib/repos/direction.ts", "lib/temples/network.ts", "lib/temples/levers.ts"];
    for (const f of files) {
      const text = read(f);
      expect(text, f).not.toMatch(/INSERT INTO messages|sendMessage|evolution|whatsapp|campaign|campaña|newsletter|broadcast/i);
      // Los únicos avisos que nacen aquí van a administración (la petición de ayuda).
      for (const m of text.matchAll(/INSERT INTO notifications[^`]*`,\s*\[\s*(\w+)/g)) expect(m[1], f).toBe("admin");
    }
  });

  it("toda acción de Templos empieza por guard(): sesión, permiso y límite", () => {
    const actions = read("app/temple-actions.ts");
    const fns = actions.split(/\nexport async function /).slice(1);
    expect(fns.length).toBeGreaterThanOrEqual(13);
    for (const fn of fns) {
      const name = fn.slice(0, fn.indexOf("("));
      const first = fn.slice(fn.indexOf("{\n") + 2).trimStart();
      expect(first.startsWith("const v = await guard("), name).toBe(true);
    }
  });
});

describe("todo texto de la casa pasa el filtro de seguridad", () => {
  it("las pantallas, los componentes y las reglas de Templos", () => {
    const mine = sources().filter(([file]) => /(^|\/)(templos|temples|direccion|direction)(\/|$)/.test(file) || file === "app/temple-actions.ts");
    expect(mine.length).toBeGreaterThanOrEqual(14);
    for (const [file, text] of mine) expect(screenText(text), file).toEqual({ allowed: true });
    for (const [, text] of NETWORK_BY_PLAN) expect(screenText(text)).toEqual({ allowed: true });
    for (const label of Object.values(EVENT_RANK_LABEL)) expect(screenText(label)).toEqual({ allowed: true });
    for (const plan of Object.values(PLANS)) expect(screenText(plan.includes.join(" "))).toEqual({ allowed: true });
  });

  it("los Templos y eventos de la demostración, y ninguno lleva precio", async () => {
    const temples = await listAllTemples();
    expect(temples).toHaveLength(5);
    for (const t of temples) {
      const text = [t.name, t.city, t.zone, t.description, t.hours, t.houseRules, ...t.spaces, ...t.events.flatMap((e) => [e.title, e.description])].join(" ");
      expect(screenText(text), t.slug).toEqual({ allowed: true });
      expect(text, t.slug).not.toMatch(/€|\beuros?\b|\bprecio\b|\btarifa\b|\bentrada:\s*\d/i);
    }
  });
});

describe("la red: quién la ve", () => {
  it("permisos por rol", () => {
    expect(can("member", "temple.view") && can("professional", "temple.view") && can("admin", "temple.view")).toBe(true);
    expect(can("member", "temple.stamp")).toBe(true);
    expect(can("professional", "temple.stamp")).toBe(false);
    expect(can("admin", "temple.stamp")).toBe(false);
    expect(can("admin", "temple.manage")).toBe(true);
    expect(can("professional", "temple.manage")).toBe(false);
    expect(can("member", "temple.manage")).toBe(false);
    expect(can("professional", "help.request")).toBe(true);
    expect(can("member", "help.request")).toBe(false);
    expect(can("admin", "help.request")).toBe(false);
    expect(can("admin", "conformity.give")).toBe(false);
    expect(can("admin", "temple.review")).toBe(false);
  });

  it("desde Ultra: Oro y sin paquete no entran; Amantes y administración, sí", () => {
    expect(NETWORK_MIN_RANK).toBe(PLANS.ultra.rank);
    expect(seesNetwork("member", 0)).toBe(false);
    expect(seesNetwork("member", PLANS.oro.rank)).toBe(false);
    expect(seesNetwork("member", PLANS.ultra.rank)).toBe(true);
    expect(seesNetwork("professional", 0)).toBe(true);
    expect(seesNetwork("admin", 0)).toBe(true);
  });

  it("un Amado Oro o sin paquete no recibe ni la lista, ni una ficha, ni puede sellar", async () => {
    for (const who of [mateo, nico]) {
      expect((await templeAccess(who)).open).toBe(false);
      expect(await listTemples(who)).toEqual([]);
      expect(await getTemple(who, T.madrid.slug)).toBeNull();
      expect(await stampPassport(who.id, T.madrid.slug, T.madrid.reception)).toEqual({ ok: false, reason: "closed" });
    }
    expect((await getPassport(mateo.id)).total).toBe(0);
  });

  it("Ultra, Macho Alfa, El Portal Rojo, una Amante y administración ven los cuatro Templos afiliados", async () => {
    for (const who of [santi, hugo, adrian, valeria, rosa, admin]) {
      const list = await listTemples(who);
      expect(list.map((t) => t.slug).sort(), who.id).toEqual([T.barcelona.slug, T.valencia.slug, T.bilbao.slug, T.madrid.slug].sort());
    }
  });

  it("un paquete caducado o cancelado cierra la red", async () => {
    await q(`UPDATE memberships SET current_period_end = now() - interval '1 day' WHERE user_id = $1::uuid`, [santi.id]);
    expect(await listTemples(santi)).toEqual([]);
    await setMembership(santi.id, "ultra", 30);
    expect((await listTemples(santi)).length).toBe(4);
    await cancelMembership(santi.id);
    expect(await getTemple(santi, T.madrid.slug)).toBeNull();
    await setMembership(santi.id, "ultra", 30);
  });

  it("solo salen Templos afiliados: el pendiente no existe para nadie y un suspendido desaparece", async () => {
    for (const who of [adrian, valeria, admin]) expect(await getTemple(who, T.pending.slug)).toBeNull();
    expect((await listAllTemples()).map((t) => t.status).sort()).toEqual(["affiliated", "affiliated", "affiliated", "affiliated", "pending"]);
    expect(await stampPassport(adrian.id, T.pending.slug, T.pending.reception)).toEqual({ ok: false, reason: "temple" });
    expect(await announcePresence(rosa.id, T.pending.slug, dayAt(1), dayAt(3))).toEqual({ ok: false, reason: "temple" });

    expect(await suspendTemple(T.bilbao.id)).toBe(true);
    expect((await listTemples(adrian)).map((t) => t.slug)).not.toContain(T.bilbao.slug);
    expect(await getTemple(valeria, T.bilbao.slug)).toBeNull();
    expect(await suspendTemple(T.bilbao.id)).toBe(false);
    // Volver a afiliar es aceptar el código otra vez: huella y fecha nuevas.
    expect(await affiliateTemple(T.bilbao.id)).not.toBeNull();
    expect((await listTemples(adrian)).map((t) => t.slug)).toContain(T.bilbao.slug);
  });

  it("los eventos se ven según el rango del paquete", async () => {
    const titles = async (who: Parameters<typeof getTemple>[0]) => (await getTemple(who, T.madrid.slug))!.events.map((e) => e.title);
    expect(await titles(santi)).toEqual(["Noche de jazz y cava"]);
    expect(await titles(hugo)).toEqual(["Noche de jazz y cava", "Cata a puerta cerrada"]);
    expect(await titles(adrian)).toEqual(["Noche de jazz y cava", "Cata a puerta cerrada", "Velada de máscaras"]);
    expect((await titles(valeria)).length).toBe(3);
    expect((await titles(admin)).length).toBe(3);
    expect(eventVisible(2, 1)).toBe(false);
    expect(eventVisible(2, 0)).toBe(false);
    expect(eventVisible(4, 3)).toBe(false);
    expect(Object.keys(EVENT_RANK_LABEL)).toEqual(["2", "3", "4"]);
  });

  it("el orden de la red es por puntuación, de más a menos", async () => {
    const scores = (await listTemples(adrian)).map((t) => t.trust.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    expect(new Set(scores).size).toBeGreaterThan(1);
  });

  it("cada paquete dice lo que abre en la red, y Oro no la menciona", () => {
    expect(PLANS.oro.includes.join(" ")).not.toMatch(/Templo/);
    expect(PLANS.ultra.includes).toContain("Red de Templos: fichas, horarios, quién ha anunciado que está y eventos abiertos");
    expect(PLANS["macho-alfa"].includes).toContain("Eventos privados de la red de Templos y zona reservada donde la haya");
    expect(PLANS["portal-rojo"].includes).toContain("Conserjería de la casa y veladas de El Portal Rojo en los Templos");
    expect(PLANS["diosa-gestion"].includes.join(" ")).not.toMatch(/Templo/);
    expect(NETWORK_BY_PLAN.map(([id]) => id)).toEqual(["oro", "ultra", "macho-alfa", "portal-rojo"]);
  });

  it("las cortesías son de hostelería, nunca un servicio de una persona, y crecen con el paquete", () => {
    expect(TEMPLE_PERKS.oro).toEqual([]);
    expect(TEMPLE_PERKS.ultra).toEqual(["Copa de bienvenida", "Guardarropa"]);
    expect(TEMPLE_PERKS["macho-alfa"].length).toBeGreaterThan(TEMPLE_PERKS.ultra.length);
    expect(TEMPLE_PERKS["portal-rojo"]).toContain("Conserjería de la casa");
    for (const perk of Object.values(TEMPLE_PERKS).flat()) {
      expect(perk).not.toMatch(/amante|diosa|compañ|encuentro|cita|servicio|masaje|sesión|€|gratis/i);
      expect(screenText(perk)).toEqual({ allowed: true });
    }
  });
});

describe("presencia: «Estoy en…» lo decide ella", () => {
  it("solo sale quien es visible: edad verificada, cuenta activa y sin bloqueo con quien mira", async () => {
    const who = async (viewer: Parameters<typeof getTemple>[0], slug: string) => (await getTemple(viewer, slug))!.presence.map((p) => p.alias);
    expect(await who(adrian, T.bilbao.slug)).toEqual(["cleo.ambar"]);
    // Sin verificar: no aparece para nadie más.
    await q(`UPDATE users SET age_verified_at = NULL WHERE id = $1::uuid`, [cleo]);
    expect(await who(adrian, T.bilbao.slug)).toEqual([]);
    expect(await who(valeria, T.bilbao.slug)).toEqual([]);
    await q(`UPDATE users SET age_verified_at = now() WHERE id = $1::uuid`, [cleo]);
    // Suspendida: tampoco.
    await q(`UPDATE users SET status = 'suspended' WHERE id = $1::uuid`, [cleo]);
    expect(await who(adrian, T.bilbao.slug)).toEqual([]);
    await q(`UPDATE users SET status = 'active' WHERE id = $1::uuid`, [cleo]);
    // Un bloqueo, en cualquiera de los dos sentidos, la quita de la vista de esa persona y de nadie más.
    await q(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid)`, [cleo, adrian.id]);
    expect(await who(adrian, T.bilbao.slug)).toEqual([]);
    expect(await who(santi, T.bilbao.slug)).toEqual(["cleo.ambar"]);
    await q(`DELETE FROM blocks WHERE blocker_id = $1::uuid`, [cleo]);
    await q(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid)`, [adrian.id, cleo]);
    expect(await who(adrian, T.bilbao.slug)).toEqual([]);
    await q(`DELETE FROM blocks WHERE blocker_id = $1::uuid`, [adrian.id]);
    expect(await who(adrian, T.bilbao.slug)).toEqual(["cleo.ambar"]);
  });

  it("una presencia ya terminada no se enseña", async () => {
    const madrid = (await getTemple(adrian, T.madrid.slug))!.presence.map((p) => p.alias);
    expect(madrid).toContain("valeria.noir");
    expect(madrid).toContain("afro.dita");
    expect(madrid).not.toContain("isis.dorada"); // estuvo el mes pasado
    expect(madrid).not.toContain("lucrezia.v");
    // Quien ya está sale antes que quien llegará.
    expect(madrid.indexOf("valeria.noir")).toBeLessThan(madrid.indexOf("afro.dita"));
  });

  it("ella anuncia la suya: como mucho 60 días, sin fechas pasadas, sin solaparse y solo en Templos de la red", async () => {
    expect(checkPresenceDates("2026-13-40", dayAt(2), today)).toBe("format");
    expect(checkPresenceDates(dayAt(5), dayAt(2), today)).toBe("order");
    expect(checkPresenceDates(dayAt(-9), dayAt(-2), today)).toBe("past");
    expect(checkPresenceDates(dayAt(1), dayAt(1 + MAX_PRESENCE_DAYS), today)).toBeNull();
    expect(checkPresenceDates(dayAt(1), dayAt(2 + MAX_PRESENCE_DAYS), today)).toBe("long");
    expect(checkPresenceDates(dayAt(300), dayAt(301), today)).toBe("far");

    expect(await announcePresence(rosa.id, T.valencia.slug, dayAt(1), dayAt(62))).toEqual({ ok: false, reason: "long" });
    expect(await announcePresence(rosa.id, "no-existe", dayAt(1), dayAt(4))).toEqual({ ok: false, reason: "temple" });
    const made = await announcePresence(rosa.id, T.valencia.slug, dayAt(1), dayAt(4));
    expect(made.ok).toBe(true);
    expect(await announcePresence(rosa.id, T.madrid.slug, dayAt(3), dayAt(8))).toEqual({ ok: false, reason: "overlap" });
    expect((await announcePresence(rosa.id, T.madrid.slug, dayAt(5), dayAt(8))).ok).toBe(true);
    expect((await myPresences(rosa.id)).map((p) => p.templeSlug)).toEqual([T.valencia.slug, T.madrid.slug]);
    expect((await getTemple(adrian, T.valencia.slug))!.presence.map((p) => p.alias)).toContain("babel.rosa");
    // La base de datos tampoco admite más de 60 días, la escriba quien la escriba.
    await expect(q(`INSERT INTO temple_presence (temple_id, pro_id, starts_on, ends_on) VALUES ($1::uuid, $2::uuid, $3::date, $4::date)`, [T.madrid.id, rosa.id, dayAt(100), dayAt(161)])).rejects.toThrow();
  });

  it("quien no debe, no puede: un Amado, administración o una Amante sin verificar no anuncian nada", async () => {
    for (const id of [adrian.id, admin.id]) expect(await announcePresence(id, T.madrid.slug, dayAt(1), dayAt(3))).toEqual({ ok: false, reason: "unverified" });
    await q(`UPDATE users SET age_verified_at = NULL WHERE id = $1::uuid`, [uid(16)]);
    expect(await announcePresence(uid(16), T.valencia.slug, dayAt(20), dayAt(22))).toEqual({ ok: false, reason: "unverified" });
    await q(`UPDATE users SET age_verified_at = now() WHERE id = $1::uuid`, [uid(16)]);
  });

  it("solo ella quita su presencia", async () => {
    const mine = (await myPresences(rosa.id)).find((p) => p.templeSlug === T.madrid.slug)!;
    for (const other of [valeria.id, adrian.id, admin.id]) expect(await removePresence(other, mine.id)).toBe(false);
    expect((await myPresences(rosa.id)).length).toBe(2);
    expect(await removePresence(rosa.id, mine.id)).toBe(true);
    expect(await removePresence(rosa.id, mine.id)).toBe(false);
    expect((await myPresences(rosa.id)).map((p) => p.templeSlug)).toEqual([T.valencia.slug]);
  });
});

describe("eventos: la hora del formulario es la de España", () => {
  it("convierte hora de Madrid a instante, en invierno y en verano", () => {
    expect(madridLocalToIso("2026-12-20T21:00")).toBe("2026-12-20T20:00:00.000Z");
    expect(madridLocalToIso("2026-07-20T21:00")).toBe("2026-07-20T19:00:00.000Z");
    expect(madridLocalToIso("mañana por la noche")).toBeNull();
  });
});

describe("pasaporte del Amado", () => {
  it("el nivel sale de cuántos Templos distintos ha sellado", () => {
    expect(passportLevel(0)).toEqual({ level: 0, name: "Sin sellos", next: 1 });
    expect(passportLevel(2).name).toBe("Viajero");
    expect(passportLevel(2).next).toBe(1);
    expect(passportLevel(9)).toEqual({ level: 4, name: "Embajador de la red", next: null });
  });

  it("Adrián empieza con tres sellos en dos Templos", async () => {
    const p = await getPassport(adrian.id);
    expect([p.total, p.temples, p.level.name]).toEqual([3, 2, "Viajero"]);
  });

  it("se sella con el código de la recepción: uno por Templo y día", async () => {
    expect(await stampPassport(adrian.id, T.barcelona.slug, "CODIGO-FALSO")).toEqual({ ok: false, reason: "code" });
    expect(await stampPassport(adrian.id, T.barcelona.slug, T.madrid.reception)).toEqual({ ok: false, reason: "code" });
    expect(await stampPassport(adrian.id, T.barcelona.slug, ` ${T.barcelona.reception.toLowerCase()} `)).toEqual({ ok: true });
    expect(await stampPassport(adrian.id, T.barcelona.slug, T.barcelona.reception)).toEqual({ ok: false, reason: "already" });
    const p = await getPassport(adrian.id);
    expect([p.total, p.temples, p.level.name]).toEqual([4, 3, "Conocedor"]);
    // El sello de un día pasado no impide el de hoy.
    expect(await stampPassport(adrian.id, T.madrid.slug, T.madrid.reception)).toEqual({ ok: true });
  });

  it("quien no debe, no puede: una Amante o administración no sellan, y el código cambiado deja de valer", async () => {
    expect(await stampPassport(valeria.id, T.madrid.slug, T.madrid.reception)).toEqual({ ok: false, reason: "closed" });
    expect(await stampPassport(admin.id, T.madrid.slug, T.madrid.reception)).toEqual({ ok: false, reason: "closed" });
    const next = await setReceptionCode(T.valencia.id, "nuevo 2027");
    expect(next).toBe("NUEVO2027");
    expect(await stampPassport(santi.id, T.valencia.slug, T.valencia.reception)).toEqual({ ok: false, reason: "code" });
    expect(await stampPassport(santi.id, T.valencia.slug, "NUEVO2027")).toEqual({ ok: true });
    expect(await setReceptionCode(T.valencia.id, "abc")).toBeNull();
    // Vacío: se genera uno nuevo, de ocho caracteres.
    expect(await setReceptionCode(T.valencia.id, "")).toMatch(/^[A-Z2-9]{8}$/);
  });

  it("el código de recepción no viaja a quien mira la red", async () => {
    for (const who of [adrian, valeria, admin]) {
      const seen = JSON.stringify([await listTemples(who), await getTemple(who, T.madrid.slug)]);
      expect(seen).not.toContain(T.madrid.reception);
      expect(seen).not.toContain("Responsable (ficticia)");
      expect(seen).not.toContain("templo-venus.invalid");
    }
  });
});

describe("reseñas de un Templo", () => {
  it("solo reseña quien ha estado: Amante con presencia empezada o Amado con sello", async () => {
    const stars = { hygiene: 4, discretion: 4, treatment: 4 };
    expect(await reviewTemple(hugo.id, T.madrid.slug, stars)).toBe(false); // sin sello
    expect(await reviewTemple(mateo.id, T.madrid.slug, stars)).toBe(false);
    expect(await reviewTemple(admin.id, T.madrid.slug, stars)).toBe(false);
    expect(await reviewTemple(uid(16), T.barcelona.slug, stars)).toBe(false); // Nyx llega dentro de unos días: aún no ha estado
    expect(await reviewTemple(rosa.id, T.valencia.slug, stars)).toBe(false); // lo mismo
    expect(await reviewTemple(uid(12), T.madrid.slug, stars)).toBe(true); // Lucrezia estuvo el mes pasado
    expect(await reviewTemple(santi.id, T.valencia.slug, stars)).toBe(true); // selló en el test anterior
    expect(await reviewTemple(santi.id, T.pending.slug, stars)).toBe(false);
    expect((await reviewableTemples(santi.id)).map((t) => t.slug)).toEqual([T.valencia.slug]);
    expect((await reviewableTemples(hugo.id))).toEqual([]);
  });

  it("una por persona y Templo: repetirla la sustituye", async () => {
    const count = async () => (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM temple_reviews WHERE temple_id = $1::uuid`, [T.madrid.id]))!.n;
    const before = await count();
    expect(await reviewTemple(adrian.id, T.madrid.slug, { hygiene: 3, discretion: 5, treatment: 5 })).toBe(true);
    expect(await count()).toBe(before);
    expect((await getTemple(adrian, T.madrid.slug))!.mine.review).toEqual({ hygiene: 3, discretion: 5, treatment: 5 });
    await expect(q(`INSERT INTO temple_reviews (temple_id, author_id, hygiene, discretion, treatment) VALUES ($1::uuid, $2::uuid, 6, 1, 1)`, [T.madrid.id, hugo.id])).rejects.toThrow();
  });

  it(`con menos de ${MIN_REVIEWS} reseñas la media ni se enseña ni puntúa: nadie queda señalado`, async () => {
    const list = await listTemples(adrian);
    expect(list.find((t) => t.slug === T.madrid.slug)!.reviews).not.toBeNull();
    expect(list.find((t) => t.slug === T.barcelona.slug)!.reviews).toBeNull();
    expect(list.find((t) => t.slug === T.bilbao.slug)!.reviews).toBeNull();
    // La reseña de cada cual solo la ve su autor.
    expect((await getTemple(valeria, T.barcelona.slug))!.mine.review).toBeNull();
    expect((await getTemple(isis, T.barcelona.slug))!.mine.review).toEqual({ hygiene: 5, discretion: 5, treatment: 5 });
  });
});

describe("conformidad tras un encuentro", () => {
  const encounter = async (pro: string, member: string, title: string) =>
    (await q1<{ id: string }>(`SELECT id FROM encounters WHERE pro_id = $1::uuid AND member_id = $2::uuid AND title = $3`, [pro, member, title]))!.id;
  const yes = { asAgreed: true, respectful: true, punctual: true };

  it("quien no debe, no puede: solo las dos partes del encuentro, y cada una una vez", async () => {
    const id = await encounter(isis.id, adrian.id, "Tarde de manos de seda");
    for (const outsider of [valeria.id, leo, admin.id, mateo.id]) expect(await giveConformity(id, outsider, yes)).toBe(false);
    expect(await giveConformity(id, adrian.id, { asAgreed: true, respectful: true, punctual: false })).toBe(true);
    // Repetir no cambia lo ya dicho.
    expect(await giveConformity(id, adrian.id, yes)).toBe(false);
    const row = await q1<{ subject_id: string; punctual: boolean }>(`SELECT subject_id, punctual FROM conformities WHERE encounter_id = $1::uuid AND author_id = $2::uuid`, [id, adrian.id]);
    expect(row).toEqual({ subject_id: isis.id, punctual: false });
    expect(await giveConformity(id, isis.id, yes)).toBe(false); // ella ya la había dado
    expect(await giveConformity(uid(999999), adrian.id, yes)).toBe(false);
  });

  it("cada cual sabe cuáles ha confirmado; de la otra parte no se le dice nada", async () => {
    const conv = (await q1<{ id: string }>(`SELECT id FROM conversations WHERE pro_id = $1::uuid AND member_id = $2::uuid`, [valeria.id, leo]))!.id;
    const azotea = await encounter(valeria.id, leo, "Cena en la azotea");
    const baraja = await encounter(valeria.id, leo, "La baraja de preguntas");
    expect((await conformitiesGiven(conv, leo)).sort()).toEqual([azotea, baraja].sort());
    expect(await conformitiesGiven(conv, valeria.id)).toEqual([azotea]);
    expect(await conformitiesGiven(conv, adrian.id)).toEqual([]);
    expect(await conformitiesGiven(conv, admin.id)).toEqual([]);
  });
});

describe("puntuación de confianza", () => {
  it("los apartados suman 100 y las denuncias con razón restan", () => {
    expect(amanteTrust({ verified: true, profileComplete: 1, replyMinutes: 5, conformity: 1, ageDays: 999, upheldReports: 0 }).score).toBe(100);
    expect(amanteTrust({ verified: false, profileComplete: 0, replyMinutes: 99999, conformity: 0, ageDays: 0, upheldReports: 0 }).score).toBe(2);
    expect(amadoTrust({ conformity: 1, ageDays: 999, activePlan: true, upheldReports: 0 }).score).toBe(100);
    expect(amadoTrust({ conformity: 0, ageDays: 0, activePlan: false, upheldReports: 4 }).score).toBe(0);
    expect(templeTrust({ reviews: { hygiene: 5, discretion: 5, treatment: 5 }, affiliatedDays: 999, attendedHelp: 0 }).score).toBe(100);
    expect([trustBand(100), trustBand(79), trustBand(59), trustBand(10)]).toEqual(["Alta", "Buena", "En marcha", "Baja"]);
  });

  it("las entradas no llevan ninguna cuenta de encuentros, y el criterio que se enseña lo dice", () => {
    const code = read("lib/temples/trust.ts").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    // Ninguna entrada de los tres tipos es un número de encuentros, citas, servicios, conformidades ni gasto.
    const fields = [...code.matchAll(/export type (\w+TrustInput) = \{([\s\S]*?)\n\};/g)].flatMap((m) => [...m[2]!.matchAll(/^\s{2}(\w+)\??:/gm)].map((f) => f[1]!));
    expect(fields.sort()).toEqual(["activePlan", "affiliatedDays", "ageDays", "ageDays", "attendedHelp", "conformity", "conformity", "profileComplete", "replyMinutes", "reviews", "upheldReports", "upheldReports", "verified"].sort());
    expect(code).not.toMatch(/encounters?\b|servic|appointment|earning|cents/i);
    for (const kind of ["amante", "amado", "templo"] as const) {
      const e = TRUST_EXPLAIN[kind];
      expect(e.rows.reduce((n, r) => n + r[1], 0), kind).toBe(100);
      expect(e.never, kind).toMatch(/No cuenta cuánt[oa]s/);
      for (const text of [e.intro, e.minus, e.never, ...e.rows.flatMap((r) => [r[0], r[2]])]) expect(screenText(text), text).toEqual({ allowed: true });
    }
  });

  it("la puntuación no cambia al añadir encuentros, ni al repetir las mismas respuestas", async () => {
    const before = { valeria: (await amanteTrustFor([valeria.id])).get(valeria.id)!, leo: (await amadoTrustForAmante(valeria.id)).get(leo)! };
    for (let i = 0; i < 25; i++) {
      await q(`INSERT INTO encounters (pro_id, member_id, title, happened_on) VALUES ($1::uuid, $2::uuid, $3, current_date - $4::int)`, [valeria.id, leo, `Encuentro de prueba ${i}`, i]);
    }
    expect((await amanteTrustFor([valeria.id])).get(valeria.id)).toEqual(before.valeria);
    expect((await amadoTrustForAmante(valeria.id)).get(leo)).toEqual(before.leo);
    // Veinticinco conformidades más con las mismas respuestas que ya tenían: la proporción es la misma, la puntuación también.
    await q(
      `INSERT INTO conformities (encounter_id, author_id, subject_id, as_agreed, respectful, punctual)
       SELECT e.id, a.id, CASE WHEN a.id = e.pro_id THEN e.member_id ELSE e.pro_id END, true, true, true
         FROM encounters e CROSS JOIN (SELECT $1::uuid AS id UNION ALL SELECT $2::uuid) a
        WHERE e.pro_id = $1::uuid AND e.member_id = $2::uuid AND e.title LIKE 'Encuentro de prueba %'`,
      [valeria.id, leo],
    );
    expect((await amanteTrustFor([valeria.id])).get(valeria.id)).toEqual(before.valeria);
    expect((await amadoTrustForAmante(valeria.id)).get(leo)).toEqual(before.leo);
    // Y el orden de la red tampoco se mueve.
    expect((await getTemple(adrian, T.madrid.slug))!.presence.map((p) => p.alias).slice(0, 1)).toEqual(["valeria.noir"]);
    await q(`DELETE FROM encounters WHERE title LIKE 'Encuentro de prueba %'`);
  });

  it("una conformidad peor sí la baja, y una denuncia con razón también", async () => {
    const base = (await amanteTrustFor([ishtar])).get(ishtar)!;
    const good = (await amanteTrustFor([cleo])).get(cleo)!;
    const part = (t: typeof base, key: string) => t.parts.find((p) => p.key === key)!.points;
    expect(part(base, "conformity")).toBeLessThan(part(good, "conformity"));
    // Cleo tiene una denuncia abierta contra su perfil: abierta no cuenta; con la razón dada, resta.
    expect(good.penalty).toBe(0);
    await q(`UPDATE reports SET status = 'actioned' WHERE target_type = 'profile' AND target_id = $1::uuid`, [cleo]);
    expect((await amanteTrustFor([cleo])).get(cleo)!.penalty).toBe(15);
    await q(`UPDATE reports SET status = 'open' WHERE target_type = 'profile' AND target_id = $1::uuid`, [cleo]);
  });

  it("la Amante ve la puntuación de quien le encendió una llama, y de nadie más", async () => {
    const seen = await amadoTrustForAmante(valeria.id);
    expect([...seen.keys()].sort()).toEqual([leo, mateo.id, uid(54), uid(56)].sort());
    for (const hidden of [santi.id, adrian.id, dario, nico.id]) expect(seen.has(hidden)).toBe(false);
    for (const t of seen.values()) expect(t.score >= 0 && t.score <= 100).toBe(true);
    // Un Amado y administración no reciben la de nadie por esta vía.
    expect((await amadoTrustForAmante(adrian.id)).size).toBe(0);
    expect((await amadoTrustForAmante(admin.id)).size).toBe(0);
    // Un bloqueo la retira.
    await q(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid)`, [mateo.id, valeria.id]);
    expect((await amadoTrustForAmante(valeria.id)).has(mateo.id)).toBe(false);
    await q(`DELETE FROM blocks WHERE blocker_id = $1::uuid`, [mateo.id]);
  });

  it("cada cual ve la suya con su desglose; administración no tiene", async () => {
    expect((await ownTrust(valeria))!.parts.map((p) => p.key)).toEqual(["verified", "profile", "reply", "conformity", "seniority"]);
    expect((await ownTrust(adrian))!.parts.map((p) => p.key)).toEqual(["conformity", "seniority", "plan"]);
    expect(await ownTrust(admin)).toBeNull();
    // La puntuación de una Amante no se calcula para una cuenta que no lo es.
    expect((await amanteTrustFor([adrian.id, admin.id])).size).toBe(0);
  });
});

describe("ayuda confidencial", () => {
  it("el canal de la Policía contra la trata está a mano", () => {
    expect(POLICE_LINE.phone).toBe("900 10 50 90");
    expect(POLICE_LINE.email).toBe("trata@policia.es");
    expect(POLICE_LINE.tel).toBe("+34900105090");
  });

  it("solo una Amante escribe; solo administración lee; a ella no le queda historial", async () => {
    expect(await createHelpRequest(adrian.id, null, "hola", false)).toBeNull();
    expect(await createHelpRequest(admin.id, null, "hola", false)).toBeNull();
    const id = await createHelpRequest(isis.id, T.barcelona.slug, "Me han dicho que si me voy pierdo la fianza.", true);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const inbox = await listHelpRequests();
    expect(inbox[0]).toMatchObject({ id, alias: "isis.dorada", templeName: "Casa Hathor", urgent: true, status: "open" });
    // La bandeja solo la importa la pantalla de administración: ninguna pantalla de la Amante la lee.
    const importers = sources().filter(([file, text]) => file !== "lib/repos/temples.ts" && /\blistHelpRequests\b/.test(text)).map(([file]) => file);
    expect(importers).toEqual(["app/(app)/admin/templos/page.tsx"]);
    expect(read("app/(app)/admin/templos/page.tsx")).toMatch(/requireRole\("admin"\)/);
    // Y pedir ayuda no le crea ningún aviso a ella.
    expect(read("app/temple-actions.ts")).not.toMatch(/'help'[^\n]*\n[^\n]*v\.id/);
  });

  it("el filtro de seguridad no rechaza una petición de ayuda: lo que detecta la marca como urgente", () => {
    const text = "Me tienen retenida y me han quitado el pasaporte.";
    expect(screenText(text).allowed).toBe(false);
    const action = read("app/temple-actions.ts");
    const body = action.slice(action.indexOf("export async function askHelpAction"), action.indexOf("export async function handleHelpAction"));
    expect(body).not.toMatch(/safetyError\(/);
    expect(body).toMatch(/const urgent = !screenText\(message\.data\)\.allowed/);
  });

  it("pedir ayuda no cambia nada a la vista; atenderla sí baja la puntuación del Templo; descartarla, no", async () => {
    const score = async () => (await listTemples(adrian)).find((t) => t.slug === T.barcelona.slug)!.trust;
    const before = await score();
    const open = (await listHelpRequests()).find((h) => h.status === "open" && h.templeName === "Casa Hathor")!;
    expect(await score()).toEqual(before);
    expect(await handleHelpRequest(open.id, admin.id, "attended")).toBe(true);
    expect((await score()).penalty).toBe(20);
    expect((await score()).score).toBe(Math.max(0, before.score - 20));
    expect(await handleHelpRequest(open.id, admin.id, "dismissed")).toBe(false);
    const other = await createHelpRequest(isis.id, T.barcelona.slug, "Me equivoqué de botón.", false);
    expect(await handleHelpRequest(other!, admin.id, "dismissed")).toBe(true);
    expect((await score()).penalty).toBe(20);
    await q(`UPDATE help_requests SET status = 'dismissed' WHERE id = $1::uuid`, [open.id]);
  });
});

describe("código de afiliación", () => {
  it("dice las cinco cosas acordadas y pasa el filtro", () => {
    const text = AFFILIATION_CLAUSES.join(" ");
    expect(text).toMatch(/Ninguna Amante debe nada a la casa por estar/);
    expect(text).toMatch(/retiene la documentación/);
    expect(text).toMatch(/No hay cuotas de servicios, ni mínimos, ni multas/);
    expect(text).toMatch(/entra y sale cuando quiere/);
    expect(text).toMatch(/Solo personas adultas/);
    for (const c of AFFILIATION_CLAUSES) expect(screenText(c), c).toEqual({ allowed: true });
  });

  it("la huella cambia si cambia el Templo, quien lo acepta, la fecha o una letra del texto", () => {
    const a = { slug: "templo-de-prueba", signer: "Responsable de prueba", acceptedAt: "2026-12-01T10:00:00.000Z" };
    const hash = affiliationHash(a);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(affiliationHash({ ...a })).toBe(hash);
    expect(affiliationHash({ ...a, slug: "otro-templo" })).not.toBe(hash);
    expect(affiliationHash({ ...a, signer: "Otra persona" })).not.toBe(hash);
    expect(affiliationHash({ ...a, acceptedAt: "2026-12-01T10:00:00.001Z" })).not.toBe(hash);
    expect(affiliationHash(a, "templos-0")).not.toBe(hash);
    expect(buildAffiliation(a)).toContain(`Versión: ${AFFILIATION_VERSION}`);
    expect(affiliationIntact(a, AFFILIATION_VERSION, hash)).toBe(true);
    expect(affiliationIntact(a, "templos-0", affiliationHash(a, "templos-0"))).toBe(false);
    expect(affiliationIntact(a, AFFILIATION_VERSION, null)).toBe(false);
  });

  it("afiliar guarda versión, responsable, fecha y huella junto al Templo, y la ficha la comprueba", async () => {
    expect(slugify("Jardín de Ishtar Valencia")).toBe("jardin-de-ishtar-valencia");
    const fields = { name: "Casa de Prueba", city: "Zaragoza", zone: "", description: "", hours: "", spaces: [], houseRules: "", contact: "" };
    const made = (await createTemple(fields))!;
    expect(made.slug).toBe("casa-de-prueba-zaragoza");
    expect(await createTemple(fields)).toBeNull(); // mismo nombre y ciudad
    expect(await getTemple(adrian, made.slug)).toBeNull(); // pendiente: no existe para nadie
    expect(await affiliateTemple(made.id)).toBeNull(); // sin responsable apuntado no se afilia
    await q(`UPDATE temples SET contact = 'Responsable de prueba' WHERE id = $1::uuid`, [made.id]);
    const done = (await affiliateTemple(made.id))!;
    expect(done.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(await affiliateTemple(made.id)).toBeNull(); // ya lo está
    const seen = (await getTemple(adrian, made.slug))!;
    expect(seen.affiliation).toMatchObject({ version: AFFILIATION_VERSION, sha256: done.sha256, intact: true });
    // Cambiar a mano el responsable que lo aceptó rompe la comprobación.
    await q(`UPDATE temples SET code_signer = 'Otra persona' WHERE id = $1::uuid`, [made.id]);
    expect((await getTemple(adrian, made.slug))!.affiliation.intact).toBe(false);
    // La base de datos no admite un Templo afiliado sin código aceptado.
    await expect(q(`UPDATE temples SET code_sha256 = NULL WHERE id = $1::uuid`, [made.id])).rejects.toThrow();
    expect(await createTempleEvent(made.id, { title: "Inauguración", description: "", startsAt: new Date(Date.now() + 86_400_000).toISOString(), minRank: 2 })).toMatch(/^[0-9a-f-]{36}$/);
    await q(`DELETE FROM temples WHERE id = $1::uuid`, [made.id]);
    // Los cuatro de la demostración llevan su huella y coincide.
    for (const t of (await listAllTemples()).filter((x) => x.status === "affiliated")) expect(t.affiliation?.intact, t.slug).toBe(true);
  });
});

describe("panel de Dirección: métricas de la plataforma, no de personas", () => {
  it("ocho semanas, paquetes por tipo e ingresos por cuotas", async () => {
    const d = await getDirection();
    expect(d.weeks).toHaveLength(WEEKS);
    expect(d.weeks.map((w) => w.week)).toEqual([...d.weeks.map((w) => w.week)].sort());
    expect(d.weeks.reduce((n, w) => n + w.messages, 0)).toBeGreaterThan(5);
    expect(d.weeks.reduce((n, w) => n + w.signups, 0)).toBeGreaterThan(2);
    const live = await q<{ plan: keyof typeof PLANS; n: number }>(`SELECT plan, count(*)::int AS n FROM memberships WHERE status = 'active' AND current_period_end > now() GROUP BY plan`);
    for (const p of live) expect(d.plans.find((x) => x.id === p.plan)!.active).toBe(p.n);
    expect(d.monthlyFeesCents).toBe(live.reduce((n, p) => n + p.n * PLANS[p.plan].monthlyCents, 0));
    expect(d.network.affiliated).toBe(4);
    expect(d.network.pending).toBe(1);
    expect(d.reports.open).toBeGreaterThan(0);
  });

  it("no sale ninguna persona ni ninguna cuenta de encuentros", async () => {
    const d = await getDirection();
    const json = JSON.stringify(d);
    const people = await q<{ alias: string; display_name: string; id: string }>(`SELECT pr.alias, pr.display_name, pr.user_id AS id FROM profiles pr JOIN users u ON u.id = pr.user_id WHERE u.role <> 'admin'`);
    expect(people.length).toBeGreaterThan(10);
    for (const p of people) {
      expect(json, p.alias).not.toContain(p.alias);
      expect(json, p.id).not.toContain(p.id);
      // Un nombre de pila puede coincidir con una diosa («Ishtar»): se comprueba el nombre completo.
      if (p.display_name.includes(" ")) expect(json, p.display_name).not.toContain(p.display_name);
    }
    const keys = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") {
        for (const [k, x] of Object.entries(v)) {
          keys.add(k);
          walk(x);
        }
      }
    };
    walk(d);
    for (const k of keys) expect(k).not.toMatch(/encounter|encuentro|service|servicio|alias|userId|proId|memberId|ranking/i);
    // El repositorio solo cuenta encuentros para nada: la única mención es el cruce que da la ciudad de una conformidad.
    const repo = read("lib/repos/direction.ts").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect([...repo.matchAll(/\bencounters\b/g)].length).toBe(1);
    expect(repo).not.toMatch(/\b(earnings|appointments|services|redoor_agreements)\b/);
  });

  it("la conformidad sale por ciudad como proporción, y no se enseña con pocas respuestas", async () => {
    const d = await getDirection();
    const cities = Object.fromEntries(d.cityConformity.map((c) => [c.city, Math.round(c.pct)]));
    expect(cities.Madrid).toBe(100);
    expect(cities.Valencia).toBe(75);
    expect(cities.Bilbao).toBe(100);
    expect(cities.Barcelona).toBeUndefined(); // menos de tres respuestas
    expect(d.citiesWithheld).toBe(1);
    expect(MIN_CITY_ANSWERS).toBe(3);
    // Por Templo: la media de sus reseñas, solo con las mínimas.
    expect(d.templeConformity.map((t) => t.name)).toEqual(["Templo de Venus"]);
    expect(d.templesWithheld).toBe(3);
  });

  it("las palancas son frases completas sobre la plataforma, nunca sobre los encuentros de nadie", async () => {
    const d = await getDirection();
    const texts = d.levers.map((l) => l.text);
    expect(texts).toContain("En Bilbao hay un Templo sin horario publicado.");
    expect(texts).toContain("En Bilbao hay un Templo sin eventos próximos.");
    expect(texts).toContain("En Valencia la conformidad está en el 75 %: revisa las denuncias abiertas de esa ciudad.");
    expect(texts.some((t) => t.startsWith("Hay un Templo pendiente de afiliar"))).toBe(true);
    expect(texts[0]).toMatch(/petici(ón|ones) de ayuda sin atender/);
    for (const t of texts) {
      expect(t, t).toMatch(/^[A-ZÁÉÍÓÚÑ].*\.$/);
      expect(t, t).not.toMatch(/encuentro|servicio|cita\b|citas\b|sube|aumenta|más clientes|factur/i);
      expect(screenText(t), t).toEqual({ allowed: true });
    }
  });

  it("las reglas de las palancas, sin base de datos: plurales y nada que señale a una persona", () => {
    const base: LeverInput = { openHelp: 0, openReports: 0, openPlanRequests: 0, unverifiedAmantes: 0, replyMinutes: 30, temples: [], cityConformity: [] };
    expect(leversFor(base)).toEqual([]);
    const temple = { name: "Templo A", city: "Bilbao", status: "affiliated" as const, hasHours: false, hasSpaces: true, hasRules: true, upcomingEvents: 2, reviewPct: null, attendedHelp: 0 };
    expect(leversFor({ ...base, temples: [temple, { ...temple, name: "Templo B" }, { ...temple, name: "Templo C" }] }).map((l) => l.text)).toEqual(["En Bilbao hay 3 Templos sin horario publicado."]);
    expect(leversFor({ ...base, temples: [{ ...temple, status: "suspended" }] })).toEqual([]);
    expect(leversFor({ ...base, openHelp: 2, openReports: 1 }).map((l) => l.tone)).toEqual(["urgent", "act"]);
    expect(leversFor({ ...base, replyMinutes: 3000 })[0]!.text).toMatch(/^Un mensaje tarda una mediana de 2 d/);
    expect(leversFor({ ...base, cityConformity: [{ city: "Madrid", pct: 92 }] })).toEqual([]);
  });
});
