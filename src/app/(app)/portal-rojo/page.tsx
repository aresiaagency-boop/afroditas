import type { Metadata } from "next";
import Link from "next/link";
import { Fold, shineClass, ShineTitle, toneForRole } from "@/components/diamond";
import { AgreementExplainer } from "@/components/redoor/agreement-explainer";
import { IntensityMeter } from "@/components/redoor/meter";
import { DecideForm, EnterRedoorForm, ExitRedoorButton, ProposeForm, WithdrawButton } from "@/components/redoor/redoor-forms";
import { RedsidePicker } from "@/components/redoor/redside-picker";
import { requireRole } from "@/lib/auth/session";
import { UNIVERSE_META, UNIVERSE_ORDER } from "@/lib/experiences/catalog";
import { getRedside, REDSIDE, REDSIDE_EXCLUDED } from "@/lib/redside/catalog";
import { getRedsideChoices, listAgreements, listProposals, redoorAccess, redoorPartners, type ProposalStatus } from "@/lib/repos/redoor";

export const metadata: Metadata = { title: "El Portal Rojo · Las 33 Redside" };

const STATUS: Record<ProposalStatus, { label: string; tone?: "ok" | "warn" | "live" }> = {
  pending: { label: "Esperando respuesta", tone: "warn" },
  accepted: { label: "Aceptada", tone: "ok" },
  declined: { label: "No aceptada" },
  withdrawn: { label: "Retirada" },
};

const NO_PRICE = "AFRODITAS no pone precio a ninguna práctica, no reserva y no cobra encuentros. El paquete paga la entrada a la sección; el índice de cada práctica mide cuánto exige, no cuánto cuesta.";

function Excluded() {
  return (
    <Fold tone="lilac" title="Lo que no entra en El Portal Rojo" hint="Seis cosas que aquí no se proponen, y por qué">
      <ul className="grid max-w-[66ch] gap-2.5">
        {REDSIDE_EXCLUDED.map(([what, why]) => (
          <li key={what}>
            <strong>{what}.</strong> <span className="text-[var(--ink-soft)]">{why}</span>
          </li>
        ))}
      </ul>
    </Fold>
  );
}

export default async function RedoorPage() {
  const viewer = await requireRole("member", "professional");
  const access = await redoorAccess(viewer.id);
  const isAmante = viewer.role === "professional";
  const tone = toneForRole(viewer.role);
  const allowed = !!access && (isAmante ? access.ageVerified : access.ultravip);

  const head = (
    <>
      <p className="eyebrow">Solo ULTRAVIP</p>
      {/* El nombre de la sección es lo único de la app que va en rojo fuego. */}
      <ShineTitle tone="fuego" className="mt-3 text-5xl leading-[1.02] sm:text-6xl">
        El Portal Rojo
      </ShineTitle>
      <p className="display mt-2 text-2xl sm:text-3xl">
        <span className={shineClass(tone)}>Las 33 Redside</span>
      </p>
    </>
  );

  // Puerta cerrada: quien no tiene acceso no ve el catálogo, solo qué es y cómo se entra.
  if (!allowed) {
    return (
      <div className="mx-auto max-w-3xl">
        {head}
        <p className="mt-4 max-w-xl text-[var(--ink-soft)]">
          El Portal Rojo es la sección más intensa de AFRODITAS: treinta y tres prácticas de alta intensidad entre adultos, contadas sin rodeos y con sus
          cuidados. {isAmante ? "Él propone y tú dispones." : "Tú propones y ella dispone."} Nada vale sin un acuerdo firmado por los dos.
        </p>
        <p className="ld-chip mt-6 !whitespace-normal !rounded-2xl !px-4 !py-3" data-tone="warn" role="status">
          {isAmante
            ? "Podrás abrir tu Portal Rojo cuando administración haya verificado tu edad."
            : "Esta sección es solo para quien tiene el paquete El Portal Rojo, el más alto de la casa. Con él eres ULTRAVIP."}
        </p>
        <p className="mt-4 max-w-xl text-sm text-[var(--ink-faint)]">{NO_PRICE}</p>
        <div className="mt-8 grid gap-3">
          <AgreementExplainer />
          <Excluded />
        </div>
        {!isAmante && (
          <p className="ld-actions mt-6">
            <Link href="/membresias" className="ld-btn ld-plasma" data-variant="primary" data-size="sm">
              <span className="relative">Ver los paquetes</span>
            </Link>
            <Link href="/cupido" className="ld-btn" data-size="sm">
              Preguntar a Cupido
            </Link>
          </p>
        )}
      </div>
    );
  }

  // Con acceso pero sin haber cruzado: consentimiento propio.
  if (!access.consent) {
    return (
      <div className="mx-auto max-w-3xl">
        {head}
        <p className="mt-4 max-w-xl text-[var(--ink-soft)]">
          Antes de entrar, lee esto. Dentro hay treinta y tres prácticas sexuales de alta intensidad, descritas con claridad.{" "}
          {isAmante
            ? "Tú marcas de cuáles estás dispuesta a hablar. Los Amados ULTRAVIP con los que ya tengas match solo verán las que coincidan con las suyas."
            : "Tú marcas las que deseas. Solo las verá una Amante con la que ya tengas match, y solo las que coincidan con las suyas."}
        </p>
        <p className="mt-3 max-w-xl text-sm text-[var(--ink-faint)]">{NO_PRICE}</p>
        <div className="ld-xp mt-7 p-5 sm:p-6">
          <EnterRedoorForm asAmante={isAmante} />
        </div>
        <div className="mt-8 grid gap-3">
          <AgreementExplainer />
          <Excluded />
        </div>
      </div>
    );
  }

  const [selected, partners, proposals, agreements] = await Promise.all([
    getRedsideChoices(viewer.id),
    redoorPartners(viewer),
    listProposals(viewer.id),
    listAgreements(viewer.id),
  ]);
  const brief = (ids: string[]) => ids.map(getRedside).filter((x) => !!x).map((x) => ({ id: x.id, name: x.name, intensity: x.intensity }));
  const pending = proposals.filter((p) => p.status === "pending").length;

  return (
    <div className="mx-auto max-w-3xl">
      {head}
      <p className="mt-4 max-w-xl text-[var(--ink-soft)]">
        {isAmante
          ? "Treinta y tres prácticas de alta intensidad. Toca la puerta de aquellas de las que estás dispuesta a hablar. Él propone y tú dispones: aceptas una parte, la cambias o dices que no."
          : "Treinta y tres prácticas de alta intensidad. Toca la puerta de las que deseas. Tú propones y ella dispone: puede aceptar una parte, cambiarla o decir que no."}
      </p>
      <p className="mt-2 max-w-xl text-sm text-[var(--ink-faint)]">
        Lo que marcas es privado. Solo lo ve una persona con la que ya tengas match, y solo lo que coincide con lo suyo.
      </p>
      <p className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" role="note">
        {NO_PRICE}
      </p>

      <h2 className="eyebrow mt-9">
        Has marcado <span className="data">{selected.length}</span> de 33 Redside
      </h2>
      <div className="mt-3 grid gap-3">
        {UNIVERSE_ORDER.map((u, i) => {
          const list = REDSIDE.filter((x) => x.universe === u);
          const chosen = list.filter((x) => selected.includes(x.id)).length;
          const meta = UNIVERSE_META[u];
          return (
            <Fold
              key={u}
              open={i === 0}
              tone="pink"
              title={
                <span className="display text-2xl">
                  {meta.name} <span className="font-sans text-sm font-normal text-[var(--ink-soft)]">· {meta.origin}</span>
                </span>
              }
              hint={`${list.length} prácticas`}
              value={`${chosen}/${list.length}`}
            >
              <RedsidePicker practices={list} selected={selected} asAmante={isAmante} />
            </Fold>
          );
        })}
      </div>

      <h2 className="eyebrow mt-9">{isAmante ? "Él propone, tú dispones" : "Tú propones, ella dispone"}</h2>
      <div className="mt-3 grid gap-3">
        {!isAmante && (
          <Fold tone="pink" title="Nueva propuesta" hint={partners.length ? `Puedes proponer a ${partners.length} ${partners.length === 1 ? "Amante" : "Amantes"}` : "Aún no hay nadie a quien proponer"}>
            {partners.length ? (
              <ProposeForm partners={partners.map((p) => ({ alias: p.alias, displayName: p.displayName, shared: brief(p.shared) }))} />
            ) : (
              <p className="max-w-[62ch] text-[var(--ink-soft)]">
                Para proponer hace falta una Amante con la que ya tengas match y que haya abierto su Portal Rojo. Enciende llamas en{" "}
                <Link href="/llamas" className="underline underline-offset-4">
                  Llamas
                </Link>{" "}
                y vuelve cuando haya match.
              </p>
            )}
          </Fold>
        )}

        <Fold open={pending > 0} tone={pending ? "ferrari" : "lilac"} title={isAmante ? "Propuestas que te han hecho" : "Mis propuestas"} hint={pending ? "Hay propuestas esperando respuesta" : "Sin propuestas abiertas"} value={proposals.length}>
          {proposals.length === 0 ? (
            <p className="text-[var(--ink-soft)]">{isAmante ? "Todavía no te han propuesto nada." : "Todavía no has propuesto nada."}</p>
          ) : (
            <ul className="grid gap-3">
              {proposals.map((p) => (
                <li key={p.id} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10" data-proposal={p.status}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      {p.side === "member" ? "Para" : "De"} {p.otherName} <span className="font-normal text-[var(--ink-faint)]">@{p.otherAlias}</span>
                    </p>
                    <span className="ld-chip" data-tone={STATUS[p.status].tone}>
                      {STATUS[p.status].label}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[var(--ink-faint)]">
                    <IntensityMeter level={p.intensity} />
                  </p>
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    {brief(p.practiceIds).map((x) => (
                      <span key={x.id} className="ld-chip" data-tone={p.status === "accepted" && p.acceptedIds.includes(x.id) ? "ok" : undefined}>
                        {x.name}
                      </span>
                    ))}
                  </p>
                  {p.idea && <p className="mt-3 max-w-[62ch] italic text-[var(--ink-soft)] [overflow-wrap:anywhere]">«{p.idea}»</p>}
                  {p.status === "pending" && p.side === "pro" && (
                    <div className="mt-4 border-t border-white/10 pt-4">
                      <DecideForm proposalId={p.id} practices={brief(p.practiceIds)} />
                    </div>
                  )}
                  {(p.agreementId || (p.status === "pending" && p.side === "member")) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {p.agreementId && (
                        <Link href={`/portal-rojo/acuerdo/${p.agreementId}`} className="ld-btn" data-size="sm">
                          Ver el acuerdo
                        </Link>
                      )}
                      {p.status === "pending" && p.side === "member" && <WithdrawButton proposalId={p.id} />}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Fold>

        <Fold tone="lilac" shine="safe" title="Acuerdos" hint="Lo que habéis firmado, o falta por firmar" value={agreements.length}>
          {agreements.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Aún no hay acuerdos. Nacen cuando la Amante acepta una propuesta.</p>
          ) : (
            <ul className="grid gap-2.5">
              {agreements.map((a) => {
                const mineSigned = a.side === "member" ? !!a.memberSignature : !!a.proSignature;
                const state = a.revokedAt ? "Retirado" : a.inForce ? "Firmado por los dos" : mineSigned ? "Falta su firma" : "Falta tu firma";
                return (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
                    <span>
                      Con {a.otherName} <span className="text-[var(--ink-faint)]">@{a.otherAlias}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="ld-chip" data-tone={a.revokedAt ? undefined : a.inForce ? "ok" : "warn"}>
                        {state}
                      </span>
                      <Link href={`/portal-rojo/acuerdo/${a.id}`} className="ld-btn" data-size="sm">
                        Abrir
                      </Link>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Fold>

        <AgreementExplainer />
        <Excluded />
      </div>

      <div className="ld-actions mt-8">
        {!isAmante && (
          <Link href="/cupido" className="ld-btn" data-size="sm">
            Preguntar a Cupido
          </Link>
        )}
        <ExitRedoorButton />
      </div>
      <p className="mt-2 text-xs text-[var(--ink-faint)]">Al salir se borran las prácticas que marcaste y se cierran tus propuestas abiertas.</p>
    </div>
  );
}
