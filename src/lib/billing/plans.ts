/**
 * Los paquetes de AFRODITAS y sus precios.
 *
 * Se paga por usar la plataforma, nunca por un encuentro ni por una práctica: eso no pasa por AFRODITAS.
 * Los precios los fijó la dueña (2026-12-06). El Portal Rojo es el más caro y el único que abre Las 33 Redside.
 */
export type PlanId = "oro" | "ultra" | "macho-alfa" | "portal-rojo" | "diosa-gestion";

/**
 * Todos los precios son más IVA (dueña, 2026-12-07): `monthlyCents` es la base, sin impuestos.
 * En pantalla se enseña siempre la base «+ IVA» y, al lado, el total que se paga.
 * 21 % es el tipo general en España; si se vende a consumidores de otro país de la UE aplica el de su país.
 */
export const VAT_BPS = 2100;

/** Precio final, con IVA, en céntimos. */
export function withVat(cents: number): number {
  return Math.round((cents * (10000 + VAT_BPS)) / 10000);
}

export type Plan = {
  id: PlanId;
  name: string;
  /** Para quién es: Amados (`member`) o Amantes (`professional`). */
  audience: "member" | "professional";
  /** Precio mensual en céntimos de euro, sin IVA. */
  monthlyCents: number;
  /** Orden dentro de su público: a más rango, más incluye. */
  rank: number;
  /** Llamas nuevas que puede encender al mes. `null` = sin límite. No aplica a las Amantes. */
  flamesPerMonth: number | null;
  /** Abre El Portal Rojo (Las 33 Redside). Solo uno lo hace. */
  portalRojo: boolean;
  tagline: string;
  includes: readonly string[];
};

export const PLANS: Record<PlanId, Plan> = {
  oro: {
    id: "oro",
    name: "Oro",
    audience: "member",
    monthlyCents: 9900,
    rank: 1,
    flamesPerMonth: 5,
    portalRojo: false,
    tagline: "Para empezar a conocer la casa.",
    includes: ["Perfiles verificados de la casa", "Tus 33 experiencias y tus coincidencias", "Hasta 5 llamas al mes", "Chat cuando hay match"],
  },
  ultra: {
    id: "ultra",
    name: "Ultra",
    audience: "member",
    monthlyCents: 24900,
    rank: 2,
    flamesPerMonth: 15,
    portalRojo: false,
    tagline: "Para quien ya sabe lo que busca.",
    includes: ["Todo lo de Oro", "Hasta 15 llamas al mes", "Memoria privada de encuentros", "Chispas para empezar a hablar", "Reservado, si ella te lo abre", "Red de Templos: fichas, horarios, quién ha anunciado que está y eventos abiertos"],
  },
  "macho-alfa": {
    id: "macho-alfa",
    name: "Macho Alfa",
    audience: "member",
    monthlyCents: 59000,
    rank: 3,
    flamesPerMonth: null,
    portalRojo: false,
    tagline: "Sin límites y el primero de la fila.",
    includes: ["Todo lo de Ultra", "Llamas sin límite", "Tu llama aparece la primera", "Perfiles nuevos antes que nadie", "Atención directa de la casa", "Eventos privados de la red de Templos y zona reservada donde la haya"],
  },
  "portal-rojo": {
    id: "portal-rojo",
    name: "El Portal Rojo",
    audience: "member",
    monthlyCents: 149000,
    rank: 4,
    flamesPerMonth: null,
    portalRojo: true,
    tagline: "Exclusivo. El único que abre Las 33 Redside.",
    includes: ["Todo lo de Macho Alfa", "Entrada a El Portal Rojo: Las 33 Redside", "Tú propones y ella dispone", "Acuerdo firmado por los dos, con huella SHA-256", "Cupido sin tope de intensidad", "La Cámara y La Bóveda Roja, con el permiso de ella", "Conserjería de la casa y veladas de El Portal Rojo en los Templos"],
  },
  "diosa-gestion": {
    id: "diosa-gestion",
    name: "Diosa Gestión",
    audience: "professional",
    monthlyCents: 19000,
    rank: 1,
    flamesPerMonth: null,
    portalRojo: false,
    tagline: "Cuota fija. No es comisión ni depende de tus citas.",
    includes: ["Perfil verificado y mantenido", "Panel de control, agenda y Reservado", "Ayudantes de IA y soporte"],
  },
};

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];
export const MEMBER_PLANS: readonly Plan[] = PLAN_IDS.map((id) => PLANS[id]).filter((p) => p.audience === "member").sort((a, b) => a.rank - b.rank);
export const AMANTE_PLANS: readonly Plan[] = PLAN_IDS.map((id) => PLANS[id]).filter((p) => p.audience === "professional");

export function getPlan(id: string | null | undefined): Plan | undefined {
  return id && id in PLANS ? PLANS[id as PlanId] : undefined;
}

/** «1.490 €», «99 €», «24,90 €». Punto de millar; céntimos solo si los hay. */
export function formatEuros(cents: number): string {
  const whole = Math.trunc(Math.abs(cents) / 100);
  const rest = Math.abs(cents) % 100;
  const euros = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${cents < 0 ? "-" : ""}${euros}${rest ? `,${String(rest).padStart(2, "0")}` : ""} €`;
}
