import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { RequestPlanButton } from "@/components/billing/request-plan";
import { Fold, ShineTitle, toneForRole } from "@/components/diamond";
import { requireRole } from "@/lib/auth/session";
import { AMANTE_PLANS, formatEuros, MEMBER_PLANS, type Plan } from "@/lib/billing/plans";
import { flameAllowance, getMembership, openRequest } from "@/lib/repos/billing";

export const metadata: Metadata = { title: "Membresías" };

const day = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

function PlanCard({ plan, current, requested, locked }: { plan: Plan; current: boolean; requested: boolean; locked: boolean }) {
  const top = plan.portalRojo;
  return (
    <li className="ld-xp flex flex-col p-5" data-on={current} data-plan={plan.id}>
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
        <span className="data text-3xl">{formatEuros(plan.monthlyCents)}</span> <span className="text-sm text-[var(--ink-soft)]">al mes</span>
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
  const plans = isAmante ? AMANTE_PLANS : MEMBER_PLANS;
  const active = membership?.active ? membership : null;

  return (
    <div className="mx-auto max-w-5xl">
      <p className="eyebrow">Membresías</p>
      <ShineTitle tone={toneForRole(viewer.role)} className="mt-3 text-4xl leading-[1.04] sm:text-5xl">
        {isAmante ? "Tu cuota" : "Elige tu paquete"}
      </ShineTitle>
      <p className="mt-4 max-w-2xl text-[var(--ink-soft)]">
        {isAmante
          ? "Una cuota fija al mes por usar la plataforma. No es una comisión y no depende de tus citas: lo que tú acuerdes con cada Amado es cosa vuestra."
          : "Cada paquete es una cuota mensual por usar la plataforma. Cuanto más alto, más llamas puedes encender y más puertas se abren. Se paga por la plataforma, nunca por un encuentro."}
      </p>

      <p className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" role="status" data-membership-status>
        {active
          ? `Tienes ${active.plan.name}, activo hasta el ${day(active.periodEnd)}.`
          : pending
            ? `Has pedido ${pending.name}. La casa lo activará cuando confirme el pago.`
            : "Todavía no tienes ningún paquete activo."}
        {flames && active && (flames.left === null ? " Llamas sin límite este mes." : ` Te quedan ${flames.left} de ${flames.limit} llamas este mes.`)}
      </p>

      <ul className={`mt-7 grid gap-3 ${isAmante ? "max-w-md" : "sm:grid-cols-2 xl:grid-cols-4"}`}>
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} current={active?.plan.id === plan.id} requested={pending?.id === plan.id} locked={!!pending} />
        ))}
      </ul>

      <div className="mt-8 grid gap-3">
        <Fold tone="lilac" title="Cómo se paga" hint="Por ahora, la casa activa tu paquete a mano">
          <div className="grid max-w-[66ch] gap-3 text-[var(--ink-soft)]">
            <p>
              Pulsa «Pedir» en el paquete que quieras. La casa recibe tu solicitud, te indica cómo hacer el pago y, cuando lo confirma, activa tu
              paquete durante 30 días. Recibes un aviso aquí en cuanto esté activo.
            </p>
            <p>El cobro automático con tarjeta todavía no está conectado. Cuando lo esté, podrás pagar y renovar desde esta misma pantalla.</p>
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

      {!isAmante && (
        <p className="ld-actions mt-8">
          <Link href="/llamas" className="ld-btn" data-variant="ghost" data-size="sm">
            Ir a Llamas
          </Link>
          <Link href="/portal-rojo" className="ld-btn" data-variant="ghost" data-size="sm">
            <span className="shine shine-fuego">El Portal Rojo</span>
          </Link>
        </p>
      )}
    </div>
  );
}
