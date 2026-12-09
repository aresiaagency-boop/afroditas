import type { Metadata } from "next";
import Link from "next/link";
import { DiamondCard, Fold, ShineTitle, toneForRole } from "@/components/diamond";
import { requireRole } from "@/lib/auth/session";
import { LADDER } from "@/lib/billing/ladder";
import { AMANTE_PLANS, formatEuros, VAT_BPS, withVat } from "@/lib/billing/plans";
import { PLAN_KINDS } from "@/lib/finance/services";

export const metadata: Metadata = { title: "Precios" };

/** La lista de precios de la casa, con IVA. Solo con sesión. No enseña márgenes ni repartos: solo lo que paga quien compra. */
export default async function PricesPage() {
  const viewer = await requireRole("member", "professional");
  const isAmante = viewer.role === "professional";
  const packages = isAmante ? AMANTE_PLANS : LADDER;
  return (
    <div className="mx-auto max-w-4xl">
      <p className="eyebrow">Aviso de la casa</p>
      <ShineTitle tone={toneForRole(viewer.role)} className="mt-2 text-4xl sm:text-5xl">
        Lista de <span className="display-italic">precios</span>
      </ShineTitle>
      <DiamondCard className="mt-6 p-5 sm:p-6" plasma="live" data-price-notice>
        <p className="max-w-[66ch] text-[var(--ink-soft)]">
          Todo lo que tiene precio en AFRODITAS, con el IVA ({VAT_BPS / 100} %) incluido. Se paga por la plataforma y por contenido y servicios a distancia.{" "}
          <strong className="text-[var(--ink)]">Un encuentro no tiene precio aquí</strong>: ni se vende, ni se reserva, ni pasa por la casa.
        </p>
      </DiamondCard>

      <div className="mt-6 grid gap-3">
        <Fold open tone="pink" title={isAmante ? "Tu cuota" : "Paquetes"} hint="Al mes, con IVA" value={packages.length}>
          <ul className="grid gap-2" data-price-list="paquetes">
            {packages.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 rounded-2xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3" data-price={p.id}>
                <span className="min-w-0">
                  <span className="block font-semibold">{p.portalRojo ? <span className="shine shine-fuego">{p.name}</span> : p.name}</span>
                  <span className="block text-sm text-[var(--ink-soft)]">{p.tagline}</span>
                </span>
                <span className="sm:flex-none sm:text-right">
                  <span className="data block">{formatEuros(withVat(p.monthlyCents))}</span>
                  <span className="block text-xs text-[var(--ink-faint)]">{formatEuros(p.monthlyCents)} + IVA</span>
                </span>
              </li>
            ))}
          </ul>
        </Fold>
        <Fold tone="pink" title="Planes de placer" hint="Contenido y servicios a distancia. El precio lo pone cada Amante" value={PLAN_KINDS.length}>
          <ul className="grid gap-2" data-price-list="planes">
            {PLAN_KINDS.map((k) => (
              <li key={k.id} className="flex flex-col gap-1 rounded-2xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3" data-price={k.id}>
                <span className="min-w-0">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{k.name}</span>
                  <span className="block text-sm text-[var(--ink-soft)] [overflow-wrap:anywhere]">{k.what}</span>
                </span>
                <span className="sm:flex-none sm:text-right">
                  <span className="data block">
                    {formatEuros(withVat(k.suggested[0]))} – {formatEuros(withVat(k.suggested[1]))}
                  </span>
                  <span className="block text-xs text-[var(--ink-faint)]">orientativo, con IVA</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 max-w-[66ch] text-sm text-[var(--ink-faint)]">
            Es la horquilla que la casa sugiere. El precio de cada plan lo fija la Amante que lo ofrece y lo ves en su perfil antes de pedirlo.
            {isAmante ? " Publicas los tuyos en Tus Finanzas." : ""}
          </p>
          <p className="mt-3">
            <Link href={isAmante ? "/studio/finanzas" : "/planes"} className="ld-btn" data-size="sm">
              {isAmante ? "Ir a Tus Finanzas" : "Ver planes de placer"}
            </Link>
          </p>
        </Fold>
        <Fold tone="lilac" title="Las 33 experiencias y Las 33 Redside" hint="Sin tarifa: no son un producto">
          <p className="max-w-[66ch] text-[var(--ink-soft)]">
            Las experiencias y las Redside sirven para decir qué te gusta y ver con quién coincides. Ninguna tiene precio. Lo que sí puede tener precio es
            una versión a distancia que una Amante decida ofrecer como plan de placer: un relato, un audio, una pieza a medida o un rol por mensajes.
          </p>
        </Fold>
        <Fold tone="lilac" title="Colecciones de una Amante" hint="La abierta es gratis; Sexual y Explícita, con suscripción a ella">
          <p className="max-w-[66ch] text-[var(--ink-soft)]">
            Cada Amante decide el precio de su suscripción y lo ves en su perfil. Con ella se abren sus colecciones Sexual y Explícita.
          </p>
        </Fold>
      </div>
      <p className="ld-actions mt-8">
        <Link href="/membresias" className="ld-btn" data-variant="ghost" data-size="sm">
          Membresías
        </Link>
      </p>
    </div>
  );
}
