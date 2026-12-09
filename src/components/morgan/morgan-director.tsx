import { Fold } from "@/components/diamond";
import { formatEuros } from "@/lib/billing/plans";
import { configured, directionAdvice, distribute } from "@/lib/finance/morgan";
import { demandStats, getSettings, houseIncome, listShareDues, peopleTotals, productStats } from "@/lib/repos/morgan";
import { MorganSwitch, PayShare, SplitForm } from "./morgan-forms";

const pct = (bps: number) => String(bps / 100).replace(".", ",");
const day = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

/**
 * El reparto del ecosistema. Solo lo recibe el Director General: quien llama a este componente ya lo ha comprobado,
 * y a cualquier otra cuenta de administración se le enseña `DirectorOnlyNotice`.
 */
export async function MorganForDirector() {
  const settings = await getSettings();
  const [income, people, dues, products, experiences, redside] = await Promise.all([
    houseIncome(settings.activeSince), peopleTotals(), listShareDues(), productStats(), demandStats("experiencias"), demandStats("redside"),
  ]);
  const d = distribute(income, people, settings);
  const advice = directionAdvice(products, [...experiences, ...redside]);
  const active = !!settings.activeSince;
  const rows: Array<[string, number, string?]> = [
    ["Planes de placer (parte de la casa)", income.plansCents],
    ["Paquetes cobrados", income.packagesCents],
    ["Publicidad acordada", income.adsCents],
    ["Ingreso de la casa, sin IVA", d.houseCents, "total"],
    ["Costes directos y de cobro", -d.costCents],
    ["Beneficio neto", d.netCents, "total"],
    ["Reserva del Director General", d.ceoCents],
    ["Resto para repartir", d.restCents, "total"],
    ["Amantes, por su gestión", d.amantesCents],
    ["Colaboradores", d.collabsCents],
    [settings.partnerLabel, d.partnerCents],
    ["La sociedad", d.companyCents],
    ["Sin asignar (queda en la sociedad)", d.unassignedCents],
  ];
  return (
    <Fold open tone="pink" shine="plasma" title="Morgan · reparto del ecosistema" hint="Solo el Director General" value={formatEuros(d.netCents)}>
      <div className="grid gap-5" data-morgan="director">
        <p className="max-w-[66ch] text-[var(--ink-soft)]">
          {active
            ? `Morgan reparte desde el ${day(settings.activeSince!)}. Las cifras son desde ese día. Las comisiones antiguas (recomendación y Templo) ya no se generan; lo anterior se respeta.`
            : configured(settings)
              ? "Vista previa: así quedaría el reparto con los porcentajes guardados sobre todo lo ingresado hasta hoy. Todavía no se apunta nada a nadie."
              : "Sin configurar. Pon los porcentajes y guarda: se quedan en la base de datos, no en el código."}
        </p>
        <dl className="grid max-w-xl gap-1.5" data-morgan-distribution>
          {rows.map(([label, cents, kind]) => (
            <div key={label} className={`flex items-baseline justify-between gap-4 ${kind ? "mt-1 border-t border-white/10 pt-2 font-semibold" : "text-[var(--ink-soft)]"}`}>
              <dt className="min-w-0 [overflow-wrap:anywhere]">{label}</dt>
              <dd className="data flex-none whitespace-nowrap">{formatEuros(cents)}</dd>
            </div>
          ))}
        </dl>
        <p className="ld-actions">
          <MorganSwitch active={active} />
        </p>
        <Fold name="morgan-dir" tone="lilac" title="Porcentajes del reparto" hint="Se guardan en la base de datos. No salen en ninguna pantalla pública">
          <SplitForm
            values={{
              ceo: pct(settings.ceoBps), solo: pct(settings.soloBps), team: pct(settings.teamBps), collab: pct(settings.collabBps),
              partner: pct(settings.partnerBps), company: pct(settings.companyBps), cost: pct(settings.costBps), partnerLabel: settings.partnerLabel,
            }}
          />
          <p className="mt-3 max-w-[66ch] text-sm text-[var(--ink-faint)]">
            La base son solo ingresos de la plataforma. Lo que una Amante cobra por sus planes no entra ni se toca. Qué es «beneficio neto» a efectos
            fiscales, y si este reparto es dividendo, nómina o factura, lo decide la gestoría.
          </p>
        </Fold>
        <Fold name="morgan-dir" tone="lilac" title="A quién se le debe su parte" hint="Amantes y colaboradores, persona por persona" value={dues.filter((x) => x.pendingCents > 0).length}>
          {dues.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Todavía no hay nada apuntado.</p>
          ) : (
            <ul className="grid gap-3" data-morgan-dues>
              {dues.map((x) => (
                <li key={`${x.role}-${x.key}`} className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <strong>{x.name}</strong> <span className="text-sm text-[var(--ink-soft)]">· {x.role === "amante" ? "Amante" : "colaborador"} · {x.operations} operaciones</span>
                    </span>
                    <span className="data flex-none text-sm">
                      {formatEuros(x.pendingCents)} pendientes · {formatEuros(x.paidCents)} pagados
                    </span>
                  </p>
                  {x.pendingCents > 0 && <PayShare role={x.role} id={x.key} name={x.name} />}
                </li>
              ))}
            </ul>
          )}
        </Fold>
        <Fold name="morgan-dir" tone="lilac" title="Qué empujar, qué juntar y qué rotar" hint="Con sumas de lo que se compra y de lo que se elige">
          <div className="grid max-w-[70ch] gap-4 text-[var(--ink-soft)]" data-morgan-advice>
            {([["Empujar", advice.push, "Todavía no hay pedidos confirmados que comparar."], ["Juntar en lotes", advice.bundle, "Hacen falta al menos dos productos con ventas."], ["Rotar del catálogo", advice.rotate, "Todo el catálogo tiene quien lo elija."]] as const).map(([title, items, empty]) => (
              <div key={title}>
                <p className="eyebrow">{title}</p>
                {items.length === 0 ? <p className="mt-1 text-sm">{empty}</p> : (
                  <ul className="mt-1 grid list-disc gap-1.5 pl-5 text-sm">
                    {items.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            <p className="text-sm text-[var(--ink-faint)]">
              Es un cálculo con reglas fijas, no un modelo. «Rotar» es una propuesta: cambiar el catálogo de las 33 experiencias o de las Redside
              lo decides tú. Estas sumas no se usan para la publicidad.
            </p>
          </div>
        </Fold>
      </div>
    </Fold>
  );
}

export function DirectorOnlyNotice() {
  return (
    <Fold tone="lilac" title="Morgan · reparto del ecosistema" hint="Reservado al Director General">
      <p className="max-w-[62ch] text-[var(--ink-soft)]" data-morgan="cerrado">
        Las ganancias totales y el reparto solo los ve el Director General. Tu cuenta de administración no los recibe.
      </p>
    </Fold>
  );
}
