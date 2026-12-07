import type { Metadata } from "next";
import { RecommendForm } from "@/components/billing/commission-forms";
import { Fold, ShineTitle } from "@/components/diamond";
import { requireRole } from "@/lib/auth/session";
import { COMMISSION_BPS, COMMISSIONABLE, HOLD_DAYS, MAX_COMMISSION_BPS, REFERRAL_DAYS } from "@/lib/billing/commissions";
import { formatEuros, PLANS } from "@/lib/billing/plans";
import { listCommissions, listReferrals, referable, type Commission, type ReferralStatus } from "@/lib/repos/commissions";

export const metadata: Metadata = { title: "Comisiones" };

const day = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { dateStyle: "medium", timeZone: "Europe/Madrid" });
const pct = (bps: number) => `${(bps / 100).toLocaleString("es-ES")} %`;
const REFERRAL: Record<ReferralStatus, { label: string; tone?: "ok" | "warn" }> = {
  proposed: { label: "Esperando su confirmación", tone: "warn" },
  confirmed: { label: "Confirmada: falta que active el paquete", tone: "warn" },
  converted: { label: "Convertida", tone: "ok" },
  declined: { label: "No fue confirmada" },
  expired: { label: "Caducada" },
};
const STATE: Record<Commission["status"], { label: string; tone?: "ok" | "warn" }> = {
  verified: { label: "Comprobada, en plazo de espera", tone: "warn" },
  payable: { label: "Lista para pagar", tone: "ok" },
  paid: { label: "Pagada", tone: "ok" },
  void: { label: "Anulada" },
};

export default async function CommissionsPage() {
  const viewer = await requireRole("professional");
  const [people, referrals, commissions] = await Promise.all([referable(viewer.id), listReferrals(viewer.id), listCommissions(viewer.id)]);
  const sum = (status: Commission["status"][]) => commissions.filter((c) => status.includes(c.status)).reduce((n, c) => n + c.amountCents, 0);
  const plans = COMMISSIONABLE.map((id) => ({ id, label: `${PLANS[id].name} · ${formatEuros(PLANS[id].monthlyCents)} + IVA al mes · tu comisión, hasta ${formatEuros(Math.floor((PLANS[id].monthlyCents * COMMISSION_BPS[id]) / 10000))}` }));

  return (
    <>
      <ShineTitle tone="diosa" as="h1" className="mt-6 text-4xl leading-[1.04] sm:text-5xl">
        Tus comisiones
      </ShineTitle>
      <p className="mt-4 max-w-2xl text-[var(--ink-soft)]">
        Si recomiendas un paquete a un Amado y él lo contrata, te llevas hasta el {pct(MAX_COMMISSION_BPS)} de ese paquete. Es una comisión por un
        producto de AFRODITAS, calculada sobre su precio sin IVA. No tiene nada que ver con tus citas: de eso la plataforma no cobra ni paga nada.
      </p>

      <dl className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          ["En plazo de espera", sum(["verified"])],
          ["Listas para pagar", sum(["payable"])],
          ["Pagadas", sum(["paid"])],
        ].map(([label, cents]) => (
          <div key={label as string} className="ld-xp p-4">
            <dt className="eyebrow">{label}</dt>
            <dd className="data mt-2 text-3xl">{formatEuros(cents as number)}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-7 grid gap-3">
        <Fold open tone="pink" title="Recomendar un paquete" hint={people.length ? "A un Amado con el que ya tengas match" : "Aún no tienes ningún match"}>
          {people.length ? (
            <RecommendForm people={people.map((p) => ({ alias: p.alias, displayName: p.displayName }))} plans={plans} />
          ) : (
            <p className="text-[var(--ink-soft)]">Solo puedes recomendar a un Amado con el que ya haya match. Corresponde a una llama y vuelve.</p>
          )}
        </Fold>

        <Fold tone="lilac" title="Tus recomendaciones" hint="Quién la ha confirmado y quién no" value={referrals.length}>
          {referrals.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Todavía no has recomendado ningún paquete.</p>
          ) : (
            <ul className="grid gap-2.5">
              {referrals.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-referral={r.status}>
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {r.plan.name} para {r.otherName} <span className="text-[var(--ink-faint)]">@{r.otherAlias}</span>
                  </span>
                  <span className="ld-chip !whitespace-normal" data-tone={REFERRAL[r.status].tone}>
                    {REFERRAL[r.status].label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold open={commissions.length > 0} tone="lilac" shine="safe" title="Comisiones comprobadas" hint="Cada una con su huella" value={commissions.length}>
          {commissions.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Aquí aparecerá cada comisión cuando el paquete que recomendaste se active.</p>
          ) : (
            <ul className="grid gap-3">
              {commissions.map((c) => (
                <li key={c.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-commission={c.status}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      <span className="data text-xl">{formatEuros(c.amountCents)}</span> · {c.plan.name} de @{c.memberAlias}
                    </p>
                    <span className="ld-chip !whitespace-normal" data-tone={STATE[c.status].tone}>
                      {STATE[c.status].label}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[var(--ink-soft)]">
                    {pct(c.rateBps)} de {formatEuros(c.baseCents)} ({c.kind === "new" ? "cliente nuevo" : "subida de paquete: sobre la diferencia"}). Comprobada el {day(c.verifiedAt)}
                    {c.status === "paid" && c.paidAt ? `; pagada el ${day(c.paidAt)}, referencia ${c.paidRef}.` : c.status === "void" ? "; anulada porque el paquete se canceló antes del plazo." : `; se puede pagar desde el ${day(c.payableAt)}.`}
                  </p>
                  <p className="mt-2 text-xs text-[var(--ink-faint)]">
                    <span className="ld-chip" data-tone={c.intact ? "ok" : "live"}>
                      {c.intact ? "Huella comprobada" : "El registro no coincide con su huella"}
                    </span>
                    <span className="data mt-2 block break-all">{c.proof}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="lilac" title="Cómo se comprueba una comisión" hint="Cuatro pasos, y los cuatro quedan guardados">
          <ol className="grid max-w-[66ch] gap-2.5 text-[var(--ink-soft)]">
            <li><strong className="text-[var(--ink)]">1. Tú recomiendas.</strong> Solo a un Amado con el que ya tengas match, y un paquete que aún no tenga.</li>
            <li><strong className="text-[var(--ink)]">2. Él lo confirma.</strong> En Membresías dice «sí, fue ella». Si no lo confirma, no hay comisión. Tiene {REFERRAL_DAYS} días.</li>
            <li><strong className="text-[var(--ink)]">3. El paquete se activa.</strong> Cuando la casa confirma su pago. Cliente nuevo: comisión sobre el precio del paquete. Si ya tenía uno inferior: sobre la diferencia. Renovar no genera comisión.</li>
            <li><strong className="text-[var(--ink)]">4. Nace la comisión, con su huella.</strong> El importe, el porcentaje y a quién va quedan fijados con una huella SHA-256 y el sello del servidor. Espera {HOLD_DAYS} días, por si el paquete se cancela, y entonces la casa te la paga.</li>
          </ol>
          <p className="mt-4 max-w-[66ch] text-xs text-[var(--ink-faint)]">
            Una comisión es un ingreso tuyo: te corresponde declararlo. Pregunta a tu gestoría cómo facturarlo.
          </p>
        </Fold>
      </div>
    </>
  );
}
