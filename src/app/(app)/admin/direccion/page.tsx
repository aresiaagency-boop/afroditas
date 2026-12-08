import type { Metadata } from "next";
import Link from "next/link";
import { Fold, ShineTitle } from "@/components/diamond";
import { BarRows, WeekChart, WeekTable, type WeekSeries } from "@/components/direction/charts";
import { requireRole } from "@/lib/auth/session";
import { formatEuros } from "@/lib/billing/plans";
import { getDirection, MIN_CITY_ANSWERS, WEEKS } from "@/lib/repos/direction";
import { fmtDay } from "@/lib/temples/format";
import type { Lever } from "@/lib/temples/levers";
import { MIN_REVIEWS, replyLabel } from "@/lib/temples/trust";

export const metadata: Metadata = { title: "Dirección" };

const LEVER: Record<Lever["tone"], { label: string; tone?: "live" | "warn" }> = {
  urgent: { label: "Urgente", tone: "live" },
  act: { label: "Actuar", tone: "warn" },
  tidy: { label: "Ordenar" },
};

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="ld-xp p-4" data-tile={label}>
      <p className="eyebrow">{label}</p>
      <p className="dv-value mt-2">{value}</p>
      {detail && <p className="mt-1.5 text-sm text-[var(--ink-soft)]">{detail}</p>}
    </div>
  );
}

const pct = (n: number) => `${Math.round(n)} %`;

export default async function DirectionPage() {
  await requireRole("admin");
  const d = await getDirection();
  const weeks = d.weeks.map((w) => fmtDay(w.week.slice(0, 10)));
  const series: WeekSeries[] = [
    { key: "signups", label: "Altas", unit: "altas", values: d.weeks.map((w) => w.signups) },
    { key: "active", label: "Cuentas activas", unit: "cuentas activas", values: d.weeks.map((w) => w.active) },
    { key: "flames", label: "Llamas", unit: "llamas", values: d.weeks.map((w) => w.flames) },
    { key: "matches", label: "Matches", unit: "matches", values: d.weeks.map((w) => w.matches) },
    { key: "messages", label: "Mensajes", unit: "mensajes", values: d.weeks.map((w) => w.messages) },
  ];
  const activePlans = d.plans.reduce((n, p) => n + p.active, 0);
  const resolved = d.reports.actioned + d.reports.dismissed;
  const urgent = d.levers.filter((l) => l.tone === "urgent").length;

  return (
    <div className="dv mx-auto max-w-5xl" data-direction>
      <p className="eyebrow">
        <Link href="/admin" className="underline-offset-4 hover:underline">
          Administración
        </Link>{" "}
        · Dirección
      </p>
      <ShineTitle tone="plasma" className="mt-3 text-4xl leading-[1.04] sm:text-5xl">
        Panel de dirección
      </ShineTitle>
      <p className="mt-4 max-w-2xl text-[var(--ink-soft)]">
        Cómo va la plataforma: actividad, membresías, calidad y la red de Templos. Son cifras de la casa entera, por semana, por paquete, por
        ciudad o por Templo. Aquí no sale ninguna persona, ni cuántos encuentros tiene nadie: eso no se mide.
      </p>
      <p className="ld-actions mt-5">
        <Link href="/admin/templos" className="ld-btn" data-size="sm">
          Gestionar Templos
        </Link>
        <Link href="/admin" className="ld-btn" data-variant="ghost" data-size="sm">
          Sala de control
        </Link>
      </p>

      <div className="ld-stack mt-7">
        <Fold tone={urgent ? "ferrari" : "lilac"} title="Palancas" hint={d.levers[0]?.text ?? "Nada que mover ahora mismo"} value={d.levers.length}>
          {d.levers.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Nada que mover ahora mismo.</p>
          ) : (
            <ul className="grid gap-2.5" data-levers>
              {d.levers.map((l) => (
                <li key={l.key} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-lever={l.tone}>
                  <span className="ld-chip flex-none" data-tone={LEVER[l.tone].tone}>
                    {LEVER[l.tone].label}
                  </span>
                  <span className="min-w-0 flex-1 basis-64">{l.text}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 max-w-[66ch] text-xs text-[var(--ink-faint)]">
            Salen de reglas fijas sobre los datos de abajo. Ninguna habla de una persona ni propone que nadie tenga más encuentros.
          </p>
        </Fold>

        <Fold open tone="pink" title="Actividad por semana" hint={`Últimas ${WEEKS} semanas, la última en curso. A la derecha, mensajes de esta semana`} value={series[4]!.values.at(-1)}>
          <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {series.map((s) => (
              <WeekChart key={s.key} series={s} weeks={weeks} />
            ))}
          </div>
          <WeekTable series={series} weeks={weeks} />
          <p className="mt-2 max-w-[66ch] text-xs text-[var(--ink-faint)]">
            Cuenta activa: la que esa semana escribió un mensaje, encendió o correspondió una llama, publicó o reaccionó. Cada gráfica tiene su
            propia escala.
          </p>
        </Fold>

        <Fold tone="pink" title="Membresías" hint="Paquetes vigentes por tipo y cuotas al mes" value={activePlans}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <BarRows
              title="Paquetes vigentes por tipo"
              labelHeader="Paquete"
              valueHeader="Vigentes"
              noteHeader="Cuotas al mes"
              rows={d.plans.map((p) => ({ label: p.name, value: p.active, display: String(p.active), note: `${formatEuros(p.monthlyCents)} al mes` }))}
            />
            <Tile label="Ingresos por cuotas" value={formatEuros(d.monthlyFeesCents)} detail="Suma mensual de las cuotas de los paquetes vigentes. Hoy se activan a mano: no es dinero cobrado por la app." />
          </div>
        </Fold>

        <Fold tone="pink" title="Calidad" hint="Conformidad, tiempo de respuesta y denuncias" value={d.reports.open ? `${d.reports.open} abiertas` : "Al día"}>
          <div className="grid gap-x-6 gap-y-7 lg:grid-cols-2">
            <div>
              {d.cityConformity.length > 0 ? (
                <BarRows meter title="Conformidad media por ciudad" labelHeader="Ciudad" valueHeader="Respuestas afirmativas" rows={d.cityConformity.map((c) => ({ label: c.city, value: c.pct, display: pct(c.pct) }))} />
              ) : (
                <p className="eyebrow">Conformidad media por ciudad</p>
              )}
              <p className="mt-2 text-xs text-[var(--ink-faint)]">
                Proporción de «sí» a: fue como acordamos, hubo respeto, puntualidad. Solo ciudades con {MIN_CITY_ANSWERS} respuestas o más
                {d.citiesWithheld > 0 ? `; ${d.citiesWithheld === 1 ? "hay una ciudad" : `hay ${d.citiesWithheld} ciudades`} con menos.` : "."}
              </p>
            </div>
            <div>
              {d.templeConformity.length > 0 ? (
                <BarRows meter title="Conformidad media por Templo" labelHeader="Templo" valueHeader="Reseñas" rows={d.templeConformity.map((t) => ({ label: `${t.name} · ${t.city}`, value: t.pct, display: pct(t.pct) }))} />
              ) : (
                <p className="eyebrow">Conformidad media por Templo</p>
              )}
              <p className="mt-2 text-xs text-[var(--ink-faint)]">
                Media de las reseñas de higiene, discreción y trato. Solo Templos con {MIN_REVIEWS} reseñas o más
                {d.templesWithheld > 0 ? `; ${d.templesWithheld === 1 ? "hay uno" : `hay ${d.templesWithheld}`} con menos.` : "."}
              </p>
            </div>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <Tile label="Respuesta mediana" value={replyLabel(d.replyMinutes)} detail="Lo que tarda una Amante en contestar un mensaje. Toda la casa, últimos 90 días." />
            <Tile label="Denuncias abiertas" value={String(d.reports.open)} detail="Se resuelven en la sala de control." />
            <Tile label="Denuncias resueltas" value={String(resolved)} detail={`${d.reports.actioned} con retirada · ${d.reports.dismissed} desestimadas`} />
          </div>
        </Fold>

        <Fold tone="pink" title="Red de Templos" hint="Afiliados, sellos y presencias" value={d.network.affiliated}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Templos afiliados" value={String(d.network.affiliated)} detail={`${d.network.pending === 1 ? "1 pendiente" : `${d.network.pending} pendientes`} · ${d.network.suspended === 1 ? "1 suspendido" : `${d.network.suspended} suspendidos`}`} />
            <Tile label="Sellos de pasaporte" value={String(d.network.stamps)} detail={`${d.network.stamps30} en los últimos 30 días`} />
            <Tile label="Presencias anunciadas" value={String(d.network.livePresences)} detail="De hoy en adelante, en Templos afiliados." />
            <Tile label="Eventos próximos" value={String(d.network.upcomingEvents)} detail={d.network.openHelp ? `${d.network.openHelp} ${d.network.openHelp === 1 ? "petición de ayuda sin atender" : "peticiones de ayuda sin atender"}` : "Ninguna petición de ayuda sin atender."} />
          </div>
        </Fold>
      </div>
    </div>
  );
}
