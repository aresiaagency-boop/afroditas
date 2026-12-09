import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AnswerButtons } from "@/components/billing/commission-forms";
import { RequestPlanButton } from "@/components/billing/request-plan";
import { Fold, ShineTitle, toneForRole } from "@/components/diamond";
import { requireRole } from "@/lib/auth/session";
import { LADDER, LADDER_PITCH, ladderFor } from "@/lib/billing/ladder";
import { AMANTE_PLANS, formatEuros, VAT_BPS, withVat, type Plan } from "@/lib/billing/plans";
import { flameAllowance, getMembership, openRequest } from "@/lib/repos/billing";
import { listReferrals } from "@/lib/repos/commissions";

export const metadata: Metadata = { title: "Membresías" };

const day = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

function PlanCard({ plan, current, requested, locked }: { plan: Plan; current: boolean; requested: boolean; locked: boolean }) {
  const top = plan.portalRojo;
  return (
    <li id={`plan-${plan.id}`} className="ld-xp flex scroll-mt-24 flex-col p-5" data-on={current} data-plan={plan.id}>
      <p className="flex flex-wrap items-center gap-2">
        {top && <span className="ld-chip">Exclusivo</span>}
        {current && (
          <span className="ld-chip" data-tone="ok">
            Tu paquete
          </span>
        )}
        {requested && !current && (
          <span className="ld-chip" data-tone="warn">
            Solicitado
          </span>
        )}
      </p>
      <h2 className="display mt-2 text-3xl leading-tight">{top ? <span className="shine shine-fuego">{plan.name}</span> : plan.name}</h2>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">{plan.tagline}</p>
      <p className="mt-4">
        <span className="data text-3xl">{formatEuros(plan.monthlyCents)}</span> <span className="text-sm text-[var(--ink-soft)]">+ IVA al mes</span>
      </p>
      <p className="mt-1 text-sm text-[var(--ink-faint)]" data-plan-total>
        Con IVA: <span className="data whitespace-nowrap">{formatEuros(withVat(plan.monthlyCents))}</span> al mes
      </p>
      <ul className="mt-4 grid flex-1 content-start gap-2 text-sm">
        {plan.includes.map((line) => (
          <li key={line} className="flex gap-2.5">
            <Check className="mt-0.5 h-4 w-4 flex-none text-[#ff1493]" aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5">
        {current ? (
          <p className="text-sm text-[var(--ink-faint)]">Ya lo tienes activo.</p>
        ) : (
          <RequestPlanButton planId={plan.id} planName={plan.name} disabled={locked} />
        )}
      </div>
    </li>
  );
}

export default async function MembershipsPage() {
  const viewer = await requireRole("member", "professional");
  const isAmante = viewer.role === "professional";
  const [membership, pending, flames] = await Promise.all([getMembership(viewer.id), openRequest(viewer.id), isAmante ? null : flameAllowance(viewer.id)]);
  // Para un Amado, de arriba abajo: El Portal Rojo primero y Oro el último (decisión de la dueña, 2026-12-08).
  const plans = isAmante ? AMANTE_PLANS : LADDER;
  const recommended = isAmante ? [] : (await listReferrals(viewer.id)).filter((r) => r.status === "proposed" || r.status === "confirmed");
  const active = membership?.active ? membership : null;
  const next = isAmante ? null : ladderFor(active?.plan ?? null);

  return (
    <div className="mx-auto max-w-5xl">
      <p className="eyebrow">Membresías</p>
      <ShineTitle tone={toneForRole(viewer.role)} className="mt-3 text-4xl leading-[1.04] sm:text-5xl">
        {isAmante ? "Tu cuota" : "Elige tu paquete"}
      </ShineTitle>
      <p className="mt-4 max-w-2xl text-[var(--ink-soft)]">
        {isAmante
          ? "Una cuota fija al mes por usar la plataforma. No es una comisión y no depende de tus citas: lo que tú acuerdes con cada Amado es cosa vuestra."
          : "Cada paquete es una cuota mensual por usar la plataforma. Empiezan por el más completo, El Portal Rojo, y bajan hasta Oro: cuanto más alto, más llamas y más puertas. Se paga por la plataforma, nunca por un encuentro."}
      </p>

      <p className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" role="status" data-membership-status>
        {active
          ? `Tienes ${active.plan.name}, activo hasta el ${day(active.periodEnd)}.`
          : pending
            ? `Has pedido ${pending.name}. La casa lo activará cuando confirme el pago.`
            : "Todavía no tienes ningún paquete activo."}
        {flames && active && (flames.left === null ? " Llamas sin límite este mes." : ` Te quedan ${flames.left} de ${flames.limit} llamas este mes.`)}
        {!isAmante && !active && " En modo gratis ves publicidad; con cualquier paquete desaparece."}
      </p>

      {next && (
        <p className="mt-3 max-w-2xl text-[var(--ink-soft)]" data-ladder-next={next.top.id}>
          {active ? "Tu siguiente puerta: " : "La casa te recomienda empezar por arriba: "}
          <span className="shine shine-fuego font-semibold">{next.top.name}</span>
          . {LADDER_PITCH["portal-rojo"]}
        </p>
      )}

      {recommended.length > 0 && (
        <section aria-labelledby="rec-h" className="mt-6">
          <h2 id="rec-h" className="eyebrow">
            Te lo recomiendan
          </h2>
          <ul className="mt-2.5 grid gap-2.5">
            {recommended.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-recommendation={r.status}>
                <p className="min-w-0 [overflow-wrap:anywhere]">
                  <strong>{r.otherName}</strong> te recomienda <strong>{r.plan.name}</strong>.
                  <span className="block text-sm text-[var(--ink-soft)]">
                    {r.status === "confirmed" ? "Has confirmado que fue ella. Si contratas ese paquete, ella recibe una comisión de la casa." : "¿Fue ella quien te lo recomendó? Si lo confirmas y lo contratas, ella recibe una comisión de la casa. A ti no te cuesta nada más."}
                  </span>
                </p>
                {r.status === "proposed" ? (
                  <AnswerButtons referralId={r.id} />
                ) : (
                  <span className="ld-chip" data-tone="ok">
                    Confirmado
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ul className={`mt-7 grid gap-3 ${isAmante ? "max-w-md" : "sm:grid-cols-2 xl:grid-cols-4"}`}>
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} current={active?.plan.id === plan.id} requested={pending?.id === plan.id} locked={!!pending} />
        ))}
      </ul>

      <div className="mt-8 grid gap-3">
        <Fold tone="lilac" title="Cómo se paga" hint="Por transferencia, con tu referencia">
          <div className="grid max-w-[66ch] gap-3 text-[var(--ink-soft)]">
            <p>
              Pulsa «Pedir» en el paquete que quieras y ve a Pagos y facturas: allí tienes la cuenta, el importe y la referencia para la transferencia.
              Cuando la casa confirma el cobro, tu paquete se activa 30 días y recibes un aviso.
            </p>
            <p>
              <Link href="/pagos" className="ld-btn" data-size="sm">
                Ir a pagos y facturas
              </Link>
            </p>
            <p>El pago con tarjeta y con Bizum todavía no está activo: depende de que el banco abra el TPV virtual. Cuando lo esté, aparecerá en esa misma pantalla.</p>
            <p>
              Los precios son más IVA ({VAT_BPS / 100} %). Debajo de cada precio tienes el total que pagas al mes, con el impuesto incluido.
            </p>
            <p>Puedes cambiar de paquete o dejarlo cuando quieras: el que tienes sigue activo hasta que termine su mes.</p>
          </div>
        </Fold>
        <Fold tone="lilac" title="Qué pagas y qué no" hint="La plataforma, nunca un encuentro">
          <div className="grid max-w-[66ch] gap-3 text-[var(--ink-soft)]">
            <p>Pagas por usar AFRODITAS: ver perfiles verificados, encender llamas, escribir cuando hay match y las secciones de tu paquete.</p>
            <p>
              AFRODITAS no pone precio a ningún encuentro ni a ninguna práctica, no reserva y no cobra citas. Lo que acordéis dos adultos lo
              habláis vosotros.
            </p>
          </div>
        </Fold>
      </div>

      <p className="ld-actions mt-8">
        <Link href="/llamas" className="ld-btn" data-variant="ghost" data-size="sm">
          Ir a Llamas
        </Link>
        <Link href="/templos" className="ld-btn" data-variant="ghost" data-size="sm">
          Templos
        </Link>
        <Link href="/precios" className="ld-btn" data-variant="ghost" data-size="sm">
          Lista de precios
        </Link>
        {!isAmante && (
          <Link href="/planes" className="ld-btn" data-variant="ghost" data-size="sm">
            Planes de placer
          </Link>
        )}
        {!isAmante && (
          <Link href="/portal-rojo" className="ld-btn" data-variant="ghost" data-size="sm">
            <span className="shine shine-fuego">El Portal Rojo</span>
          </Link>
        )}
      </p>
    </div>
  );
}
