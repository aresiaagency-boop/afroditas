import type { Metadata } from "next";
import Link from "next/link";
import { CampaignControls, CampaignReview } from "@/components/ads/ad-forms";
import { Fold, ShineTitle } from "@/components/diamond";
import { AD_CATEGORIES, AD_PACKAGES, AD_PLACEMENTS, MIN_AUDIENCE } from "@/lib/ads/catalog";
import { marketStudy, MIN_IMPRESSIONS_FOR_CTR } from "@/lib/ads/market";
import { requireRole } from "@/lib/auth/session";
import { formatEuros, withVat } from "@/lib/billing/plans";
import { listCampaigns, marketFacts, type Campaign } from "@/lib/repos/ads";

export const metadata: Metadata = { title: "Publicidad" };

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-ES", { dateStyle: "medium", timeZone: "Europe/Madrid" }) : "—");
const STATUS = { requested: "Sin revisar", active: "Activa", paused: "En pausa", ended: "Terminada", rejected: "Rechazada" } as const;
const TONE = { requested: "warn", active: "ok", paused: "warn", ended: undefined, rejected: undefined } as const;
const ctr = (c: Campaign) => (c.impressions >= MIN_IMPRESSIONS_FOR_CTR ? `${String(Math.round((c.clicks / c.impressions) * 1000) / 10).replace(".", ",")} %` : "—");

function Creative({ c }: { c: Campaign }) {
  return (
    <div className="min-w-0">
      <p className="flex flex-wrap items-center gap-2">
        <span className="ld-chip" data-tone={TONE[c.status]}>
          {STATUS[c.status]}
        </span>
        <span className="ld-chip">{c.categoryName}</span>
      </p>
      <p className="mt-2 font-semibold [overflow-wrap:anywhere]">{c.advertiser}</p>
      <p className="display mt-1 text-xl leading-tight [overflow-wrap:anywhere]">{c.headline}</p>
      <p className="mt-1 text-sm text-[var(--ink-soft)] [overflow-wrap:anywhere]">{c.body}</p>
      <dl className="mt-2 grid gap-1 text-sm text-[var(--ink-soft)]">
        <div>
          <dt className="inline text-[var(--ink-faint)]">Botón y enlace: </dt>
          <dd className="inline [overflow-wrap:anywhere]">
            «{c.cta}» → {c.url}
          </dd>
        </div>
        <div>
          <dt className="inline text-[var(--ink-faint)]">Contacto: </dt>
          <dd className="inline [overflow-wrap:anywhere]">{c.contact}</dd>
        </div>
      </dl>
    </div>
  );
}

export default async function AdsAdminPage() {
  await requireRole("admin");
  const [campaigns, facts] = await Promise.all([listCampaigns(), marketFacts()]);
  const study = marketStudy(facts);
  const requested = campaigns.filter((c) => c.status === "requested");
  const running = campaigns.filter((c) => c.status === "active" || c.status === "paused");
  const closed = campaigns.filter((c) => c.status === "ended" || c.status === "rejected");
  const income = campaigns.filter((c) => c.status !== "requested" && c.status !== "rejected").reduce((sum, c) => sum + c.priceCents, 0);

  return (
    <div className="mx-auto max-w-4xl">
      <p className="eyebrow">Administración</p>
      <ShineTitle tone="plasma" className="mt-2 text-4xl sm:text-5xl">
        Publicidad
      </ShineTitle>
      <p className="mt-4 max-w-2xl text-[var(--ink-soft)]">
        La ven solo los Amados sin paquete. Aquí revisas lo que piden las empresas, activas campañas y miras cómo van. Nada sale sin que lo
        actives tú.
      </p>
      <p className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" role="status" data-ads-summary>
        {facts.freeAccounts} {facts.freeAccounts === 1 ? "cuenta ve" : "cuentas ven"} publicidad · {facts.paidAccounts} con paquete no ven ninguna · {running.filter((c) => c.live).length} campañas
        enseñándose · {formatEuros(income)} acordados, sin IVA
      </p>

      <div className="mt-6 grid gap-3">
        <Fold tone="pink" title="Solicitudes de empresas" hint="Lo que espera tu revisión" value={requested.length} open={requested.length > 0}>
          {requested.length === 0 ? (
            <p className="text-[var(--ink-soft)]">No hay ninguna solicitud esperando.</p>
          ) : (
            <ul className="grid gap-4">
              {requested.map((c) => (
                <li key={c.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-campaign={c.id} data-status={c.status}>
                  <Creative c={c} />
                  <CampaignReview id={c.id} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-sm text-[var(--ink-faint)]">
            Antes de activar: comprueba que la empresa existe, que el enlace es suyo y que has cobrado lo acordado. La factura a la empresa se
            emite fuera de esta pantalla.
          </p>
        </Fold>

        <Fold tone="pink" title="Campañas" hint="Activas y en pausa" value={running.length}>
          {running.length === 0 ? (
            <p className="text-[var(--ink-soft)]">No hay ninguna campaña en marcha.</p>
          ) : (
            <ul className="grid gap-4">
              {running.map((c) => (
                <li key={c.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-campaign={c.id} data-status={c.status} data-live={c.live}>
                  <Creative c={c} />
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-[var(--ink-faint)]">Enseñado</dt>
                      <dd className="data">{c.impressions.toLocaleString("es-ES")}{c.impressionCap ? ` de ${c.impressionCap.toLocaleString("es-ES")}` : ""}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--ink-faint)]">Pulsado</dt>
                      <dd className="data">{c.clicks.toLocaleString("es-ES")} · {ctr(c)}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--ink-faint)]">Fechas</dt>
                      <dd>{day(c.startsAt)} – {day(c.endsAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--ink-faint)]">Acordado</dt>
                      <dd className="data">{formatEuros(c.priceCents)}</dd>
                    </div>
                  </dl>
                  <CampaignControls id={c.id} status={c.status === "paused" ? "paused" : "active"} />
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="lilac" title="Estudio de mercado" hint="Qué interesa a quien ve publicidad y dónde poner cada marca">
          <div className="grid gap-3 text-[var(--ink-soft)]">
            <p className="max-w-[66ch]">
              Sale de sumas: cuántas cuentas en modo gratis han marcado cada interés y cómo ha respondido cada categoría en los últimos 30 días.
              Por debajo de {MIN_AUDIENCE} cuentas no se enseña la cifra. No se usa nada íntimo de nadie. La recomendación es un cálculo con
              reglas fijas, no un modelo de lenguaje.
            </p>
            {study.best && (
              <p className="rounded-2xl bg-white/[0.06] px-4 py-3 text-sm ring-1 ring-white/15" data-market-best={study.best.category}>
                Mejor apuesta ahora: <strong className="text-[var(--ink)]">{study.best.name}</strong>. {study.best.advice}
              </p>
            )}
            <ul className="grid gap-2.5" data-market>
              {study.rows.map((r) => (
                <li key={r.category} className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-market-row={r.category}>
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <strong className="text-[var(--ink)]">{r.name}</strong>
                    <span className="data text-sm" data-market-audience>
                      {!AD_CATEGORIES[r.category].declarable ? "por turno" : r.audience === null ? `menos de ${MIN_AUDIENCE}` : `${r.audience} cuentas`}
                      {r.ctr !== null && ` · ${String(r.ctr).replace(".", ",")} % de pulsaciones`}
                    </span>
                  </p>
                  <p className="mt-1 text-sm">{r.advice}</p>
                </li>
              ))}
            </ul>
          </div>
        </Fold>

        <div className="ld-gold grid gap-3" data-ad-sales>
          <p className="eyebrow mt-3">Vender pautas</p>
          <Fold name="pautas" tone="lilac" title="Tarifas y paquetes de pauta" hint="Lo que ofreces a una empresa. Precio orientativo, sin IVA" value={AD_PACKAGES.length}>
            <ul className="grid gap-2.5" data-ad-packages>
              {AD_PACKAGES.map((p) => (
                <li key={p.id} className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-ad-package={p.id}>
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <strong>{p.name}</strong>
                    <span className="data ld-gold-figure">{formatEuros(p.priceCents)} + IVA</span>
                  </p>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">{p.forWhom}</p>
                  <p className="mt-1 text-sm text-[var(--ink-faint)]">
                    {p.days} días · {p.placements.map((x) => AD_PLACEMENTS[x].name).join(" y ")} · {p.impressionCap ? `hasta ${p.impressionCap.toLocaleString("es-ES")} impresiones` : "sin tope"} · con IVA {formatEuros(withVat(p.priceCents))}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-3 max-w-[66ch] text-sm text-[var(--ink-faint)]">Al activar una solicitud pones tú el precio acordado, los días y el tope: el paquete es el punto de partida, no una obligación.</p>
          </Fold>
          <Fold name="pautas" tone="lilac" title="Guía: de la solicitud al cobro" hint="Los pasos de Dirección, en orden">
            <ol className="grid max-w-[66ch] list-decimal gap-2 pl-5 text-[var(--ink-soft)]" data-ad-guide="direccion">
              <li>Llega la solicitud desde la página para empresas. Lee el anuncio y abre el enlace: tiene que ser de la empresa.</li>
              <li>Mira el estudio de mercado de esta pantalla y propón el paquete que encaje. Contesta al contacto que dejó.</li>
              <li>Envía el presupuesto y las condiciones por escrito. La empresa acepta por escrito.</li>
              <li>Cobra por transferencia y emite la factura a la empresa (hoy, fuera de esta pantalla).</li>
              <li>Con el cobro confirmado, pulsa «Activar ahora» con el precio, los días y el tope acordados.</li>
              <li>Al terminar, envía a la empresa sus dos cifras: veces enseñado y veces pulsado. Nada más.</li>
            </ol>
          </Fold>
          <Fold name="pautas" tone="lilac" title="Guía: qué decir a una empresa" hint="Lo que se vende y lo que no se promete">
            <ul className="grid max-w-[66ch] list-disc gap-2 pl-5 text-[var(--ink-soft)]" data-ad-guide="venta">
              <li>Público: personas adultas con cuenta que aún no pagan paquete. La cifra exacta está arriba, en el resumen.</li>
              <li>Formato: tarjeta de texto con titular, texto, botón y enlace. Siempre rotulada «Publicidad».</li>
              <li>Se enseña primero a quien marcó la categoría como interés. No hay segmentación por gustos íntimos y no se ofrece.</li>
              <li>No se prometen ventas ni un número de pulsaciones: se promete un periodo, unos sitios y un tope de impresiones.</li>
              <li>Las cuentas gratis ven lo abierto de la casa; lo sexual y lo explícito está cerrado para ellas. El anuncio no sale junto a ese contenido.</li>
            </ul>
          </Fold>
        </div>

        <Fold tone="lilac" title="Terminadas y rechazadas" hint="El archivo" value={closed.length}>
          {closed.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Todavía no hay ninguna.</p>
          ) : (
            <ul className="grid gap-4">
              {closed.map((c) => (
                <li key={c.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-campaign={c.id} data-status={c.status}>
                  <Creative c={c} />
                  <p className="mt-2 text-sm text-[var(--ink-soft)]">
                    {c.status === "rejected" ? `No se admitió: ${c.reviewNote ?? "sin nota"}` : `Se enseñó ${c.impressions.toLocaleString("es-ES")} veces y se pulsó ${c.clicks.toLocaleString("es-ES")}.`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="lilac" title="Las reglas de la publicidad" hint="Lo que el código hace y lo que no">
          <ul className="grid max-w-[66ch] list-disc gap-2 pl-5 text-[var(--ink-soft)]">
            <li>La ven solo los Amados sin paquete activo. Con cualquier paquete, ninguna. Las Amantes y los Templos, nunca.</li>
            <li>Antes de la publicidad va siempre la invitación de la casa: El Portal Rojo primero y, debajo, los demás paquetes de mayor a menor.</li>
            <li>Un anuncio se elige por los intereses que la persona marcó en Ajustes, por la sección o por turno. Nunca por sus experiencias, llamas o mensajes.</li>
            <li>No se guarda quién vio ni quién pulsó un anuncio: solo sumas por día y campaña.</li>
            <li>No se anuncian servicios sexuales, contactos ni encuentros, ni juego, préstamos, medicamentos, tabaco o alcohol fuerte.</li>
          </ul>
          <p className="mt-4">
            <Link href="/anunciate" className="ld-btn" data-size="sm">
              Ver la página para empresas
            </Link>
          </p>
        </Fold>
      </div>

      <p className="ld-actions mt-8">
        <Link href="/admin" className="ld-btn" data-variant="ghost" data-size="sm">
          Volver a Administración
        </Link>
      </p>
    </div>
  );
}
