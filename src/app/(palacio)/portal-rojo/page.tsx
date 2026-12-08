import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Fold, JewelArt, shineClass, ShineTitle } from "@/components/diamond";
import { Arrival } from "@/components/palace/arrival";
import { PalaceBar } from "@/components/palace/bar";
import { RedCamera, type CameraContext } from "@/components/palace/camera";
import { Chamberlain } from "@/components/palace/guide";
import { GuideBlocks } from "@/components/palace/guide-blocks";
import { KeyOpens } from "@/components/palace/key-opens";
import s from "@/components/palace/palace.module.css";
import {
  AskCameraForm, AskEverythingForm, ConventionRevoke, ConventionSign, GrantButtons, OpenPieceForm, PermitDecide, PermitStop, RequestDecide, WithdrawPieceButton,
} from "@/components/palace/vault-forms";
import { AgreementExplainer } from "@/components/redoor/agreement-explainer";
import { Excluded } from "@/components/redoor/excluded";
import { IntensityMeter } from "@/components/redoor/meter";
import { DecideForm, EnterRedoorForm, ExitRedoorButton, ProposeForm, WithdrawButton } from "@/components/redoor/redoor-forms";
import { RedsidePicker } from "@/components/redoor/redside-picker";
import { PortalPathView } from "@/components/portal/portal-path";
import { requirePalace } from "@/lib/auth/portal-pass";
import { portalPathFacts } from "@/lib/repos/profile";
import { portalPath } from "@/lib/redside/path";
import { UNIVERSE_META, UNIVERSE_ORDER } from "@/lib/experiences/catalog";
import { getRedside, REDSIDE } from "@/lib/redside/catalog";
import { FILMING_GUIDE, NO_PRICE_NOTE, palaceGuide, PIECE_GUIDE, SALA_HINT, SALA_NAME, STORAGE_NOTE, WELCOME, type Sala } from "@/lib/redside/palace";
import { getRedsideChoices, listAgreements, listProposals, redoorAccess, redoorPartners, type ProposalStatus } from "@/lib/repos/redoor";
import {
  draftConvention, getConvention, listAppearances, listMediaRequests, listOwnMedia, listPermits, vaultAudience, visibleMedia, type PermitStatus,
} from "@/lib/repos/redvault";

export const metadata: Metadata = { title: "El Portal Rojo · Las 33 Redside" };

const STATUS: Record<ProposalStatus, { label: string; tone?: "ok" | "warn" | "live" }> = {
  pending: { label: "Esperando respuesta", tone: "warn" },
  accepted: { label: "Aceptada", tone: "ok" },
  declined: { label: "No aceptada" },
  withdrawn: { label: "Retirada" },
};
const PERMIT: Record<PermitStatus, { label: string; tone?: "ok" | "warn" }> = {
  pending: { label: "Esperando su respuesta", tone: "warn" },
  granted: { label: "Cámara concedida", tone: "ok" },
  declined: { label: "No concedida" },
  ended: { label: "Cerrado" },
};

const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });
const hour = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

export default async function PalacePage({ searchParams }: { searchParams: Promise<{ llegada?: string }> }) {
  const viewer = await requirePalace();
  const access = await redoorAccess(viewer.id);
  const isAmante = viewer.role === "professional";
  const role = isAmante ? "professional" : "member";
  const allowed = !!access && (isAmante ? access.ageVerified : access.ultravip);
  // Si el paquete terminó con el pase aún vivo, la puerta vuelve a ser la puerta.
  if (!allowed) redirect("/portal-rojo/entrada");
  const arriving = (await searchParams).llegada === "1";

  // Con acceso pero sin haber dado su consentimiento propio: se pide antes de enseñar nada.
  if (!access.consent) {
    return (
      <>
        {arriving && <Arrival />}
        <PalaceBar />
        <main id="contenido" className="ld-main mx-auto max-w-3xl">
          <p className="eyebrow">Solo ULTRAVIP · antes de pasar</p>
          <ShineTitle tone="fuego" className="mt-3 text-5xl leading-[1.02] sm:text-6xl">
            El Portal Rojo
          </ShineTitle>
          <p className="mt-4 max-w-xl text-[var(--ink-soft)]">
            Antes de entrar, lee esto. Dentro hay treinta y tres prácticas sexuales de alta intensidad, descritas con claridad.{" "}
            {isAmante
              ? "Tú marcas de cuáles estás dispuesta a hablar. Los Amados ULTRAVIP con los que ya tengas match solo verán las que coincidan con las suyas."
              : "Tú marcas las que deseas. Solo las verá una Amante con la que ya tengas match, y solo las que coincidan con las suyas."}
          </p>
          <p className="mt-3 max-w-xl text-sm text-[var(--ink-faint)]">{NO_PRICE_NOTE}</p>
          <div className="pal-card mt-7 p-5 sm:p-6">
            <EnterRedoorForm asAmante={isAmante} />
          </div>
          <div className="mt-8 grid gap-3">
            <AgreementExplainer />
            <Excluded />
          </div>
        </main>
      </>
    );
  }

  const [selected, partners, proposals, agreements, permits, requests, convention, ownMedia, audience, visible, appearances] = await Promise.all([
    getRedsideChoices(viewer.id),
    redoorPartners(viewer),
    listProposals(viewer.id),
    listAgreements(viewer.id),
    listPermits(viewer.id),
    listMediaRequests(viewer.id),
    isAmante ? getConvention(viewer.id) : Promise.resolve(null),
    isAmante ? listOwnMedia(viewer.id) : Promise.resolve([]),
    isAmante ? vaultAudience(viewer.id) : Promise.resolve([]),
    isAmante ? Promise.resolve([]) : visibleMedia(viewer.id),
    isAmante ? Promise.resolve([]) : listAppearances(viewer.id),
  ]);
  const draft = isAmante && !convention ? await draftConvention(viewer.id) : null;

  const brief = (ids: string[]) => ids.map(getRedside).filter((x) => !!x).map((x) => ({ id: x.id, name: x.name, intensity: x.intensity }));
  const pending = proposals.filter((p) => p.status === "pending").length;
  const mineSigned = (a: (typeof agreements)[number]) => (a.side === "member" ? !!a.memberSignature : !!a.proSignature);
  const toSign = agreements.filter((a) => !a.revokedAt && !a.inForce && !mineSigned(a)).length;
  const livePermits = permits.filter((p) => p.status === "granted");
  const pendingPermits = permits.filter((p) => p.status === "pending");
  const pendingRequests = requests.filter((r) => r.status === "pending");
  const liveOwn = ownMedia.filter((m) => m.status === "active");
  const first = visible[0];

  // El camino de la Amante dentro del palacio: solo para ella.
  const path = isAmante ? portalPath(await portalPathFacts(viewer.id)) : null;
  const guide = palaceGuide({
    role,
    name: viewer.displayName,
    chosen: selected.length,
    partners: partners.length,
    proposalsPending: pending,
    proposalsTotal: proposals.length,
    agreementsToSign: toSign,
    agreementsInForce: agreements.filter((a) => a.inForce && !a.revokedAt).length,
    conventionSigned: !!convention,
    permitsPending: isAmante ? pendingPermits.length : pendingPermits.length,
    permitsLive: livePermits.length,
    pieces: isAmante ? liveOwn.length : visible.length,
    reveal: first ? { title: first.title, by: first.proName } : null,
    requestsPending: isAmante ? pendingRequests.length : 0,
  });
  const open = (sala: Sala) => guide.sala === sala;

  const cameraContexts: CameraContext[] = [
    ...(isAmante && convention ? [{ permitId: null, label: "Yo sola" }] : []),
    ...livePermits.map((p) => ({ permitId: p.id, label: `Con ${p.otherName}` })),
  ];
  const people = partners.map((p) => ({ alias: p.alias, displayName: p.displayName }));
  const practiceOptions = REDSIDE.map((x) => ({ id: x.id, name: x.name }));

  const sala = (id: Sala, value: React.ReactNode, children: React.ReactNode) => (
    <section id={`sala-${id}`} className="scroll-mt-20" data-sala={id}>
      <Fold open={open(id)} shine="diamante" tone="pink" title={SALA_NAME[id]} hint={SALA_HINT[id][role]} value={value}>
        {children}
      </Fold>
    </section>
  );

  return (
    <>
      {arriving && <Arrival />}
      <PalaceBar />
      <main id="contenido" className="ld-main mx-auto max-w-3xl">
        <header className={s.hall}>
          <picture>
            <source type="image/webp" srcSet="/palacio/salon-768.webp 768w, /palacio/salon-1344.webp 1344w" sizes="(min-width: 48rem) 48rem, 100vw" />
            <img className={s.hallImg} src="/palacio/salon.jpg" alt="" width={1344} height={752} fetchPriority="high" />
          </picture>
          <p className="eyebrow">Solo ULTRAVIP · dentro del palacio</p>
          {/* El nombre de la sección es lo único de la app que va en rojo fuego. */}
          <ShineTitle tone="fuego" className="mt-2 text-5xl leading-[1.02] sm:text-6xl">
            El Portal Rojo
          </ShineTitle>
          <p className="display mt-1 text-2xl sm:text-3xl">
            <span className={shineClass("diamante")}>Las 33 Redside</span>
          </p>
        </header>

        <div className="mt-6">
          <Chamberlain guide={guide} />
        </div>

        {path && (
          <div className="mt-6">
            <Fold tone="ferrari" title={<span className={shineClass("diamante")}>Tu camino en el palacio</span>} hint={path.next ? `${path.level.name} · siguiente: ${path.next.title}` : `${path.level.name} · lo tienes todo en marcha`} value={`${path.done} de ${path.total}`}>
              <PortalPathView path={path} />
            </Fold>
          </div>
        )}

        <p className="pal-rule mt-8" aria-hidden="true">
          <span />
        </p>

        <div className="mt-6 grid gap-3">
          {/* ── 1 · El Vestíbulo ── */}
          {sala(
            "vestibulo",
            null,
            <div className="grid gap-5">
              <div className="grid max-w-[62ch] gap-3 text-lg leading-snug">
                {WELCOME[role].map((line, i) => (
                  <p key={line} className={i === 0 ? "display-italic text-2xl [text-wrap:balance]" : "text-[var(--ink-soft)] [text-wrap:pretty]"}>
                    {line}
                  </p>
                ))}
              </div>
              {!isAmante && (
                <>
                  <h3 className="eyebrow">Lo que abre tu llave</h3>
                  <KeyOpens />
                </>
              )}
              {!isAmante && partners.length === 0 && (
                <p className="max-w-[62ch] text-[var(--ink-soft)]">
                  Todavía no hay nadie con quien hablar aquí dentro. Enciende llamas en{" "}
                  <Link href="/llamas" className="underline underline-offset-4">
                    Llamas
                  </Link>{" "}
                  y vuelve cuando haya match con una Amante que tenga su Portal Rojo abierto.
                </p>
              )}
              {isAmante && (
                <p className="pal-card max-w-[66ch] p-4 text-sm text-[var(--ink-soft)]" role="note">
                  {NO_PRICE_NOTE} Tu comisión es solo por los paquetes de la casa que recomiendes, en{" "}
                  <Link href="/studio/comisiones" className="underline underline-offset-4">
                    Comisiones
                  </Link>
                  .
                </p>
              )}
            </div>,
          )}

          {/* ── 2 · La Galería ── */}
          {sala(
            "galeria",
            `${selected.length}/33`,
            <div className="grid gap-3">
              <p className="max-w-[62ch] text-[var(--ink-soft)]">
                {isAmante
                  ? "Toca la puerta de aquellas de las que estás dispuesta a hablar. «Detalle» abre el guion de rol, cómo se juega y sus cuidados."
                  : "Toca la puerta de las que deseas. «Detalle» abre el guion de rol: el personaje de ella, su primera frase y cómo se juega."}{" "}
                Lo que marcas es privado: solo lo ve una persona con la que ya tengas match, y solo lo que coincide con lo suyo.
              </p>
              <h3 className="eyebrow" data-redside-count>
                Has marcado <span className="data">{selected.length}</span> de 33 Redside
              </h3>
              {UNIVERSE_ORDER.map((u) => {
                const list = REDSIDE.filter((x) => x.universe === u);
                const chosen = list.filter((x) => selected.includes(x.id)).length;
                const meta = UNIVERSE_META[u];
                return (
                  <Fold
                    key={u}
                    name="diosas"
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
            </div>,
          )}

          {/* ── 3 · El Gabinete de los Pactos ── */}
          {sala(
            "pactos",
            pending || toSign ? pending + toSign : proposals.length,
            <div className="grid gap-3">
              {!isAmante && (
                <Fold name="pactos" tone="pink" title="Nueva propuesta" hint={partners.length ? `Puedes proponer a ${partners.length} ${partners.length === 1 ? "Amante" : "Amantes"}` : "Aún no hay nadie a quien proponer"}>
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
                      <li key={p.id} className="pal-card p-4" data-proposal={p.status}>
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

              <Fold open={toSign > 0} tone="lilac" shine="safe" title="Acuerdos" hint="Lo que habéis firmado, o falta por firmar" value={agreements.length}>
                {agreements.length === 0 ? (
                  <p className="text-[var(--ink-soft)]">Aún no hay acuerdos. Nacen cuando la Amante acepta una propuesta.</p>
                ) : (
                  <ul className="grid gap-2.5">
                    {agreements.map((a) => {
                      const state = a.revokedAt ? "Retirado" : a.inForce ? "Firmado por los dos" : mineSigned(a) ? "Falta su firma" : "Falta tu firma";
                      return (
                        <li key={a.id} className="pal-card flex flex-wrap items-center justify-between gap-2 p-3.5">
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
            </div>,
          )}

          {/* ── 4 · La Cámara ── */}
          {sala(
            "camara",
            livePermits.length ? "Abierta" : pendingPermits.length ? "Pedida" : null,
            <div className="grid gap-3">
              <p className="max-w-[62ch] text-[var(--ink-soft)]">
                {isAmante
                  ? "Aquí se graba solo lo que tú quieres. A solas puedes grabar cuando quieras, con tu convenio firmado. Con un Amado, únicamente si él te lo pide y tú concedes la cámara por unas horas."
                  : "Aquí nada se graba a escondidas. Tú pides la cámara y aceptas aparecer; ella decide si se enciende y por cuántas horas. Lo grabado es suyo: lo verás cuando te lo abra."}
              </p>

              {permits.length > 0 && (
                <ul className="grid gap-2.5" data-permits>
                  {permits.map((p) => (
                    <li key={p.id} className="pal-card flex flex-wrap items-center justify-between gap-2 p-3.5" data-permit={p.status}>
                      <span>
                        Con {p.otherName} <span className="text-[var(--ink-faint)]">@{p.otherAlias}</span>
                        {p.status === "granted" && p.expiresAt && <span className="block text-sm text-[var(--ink-faint)]">Caduca el {hour.format(new Date(p.expiresAt))}</span>}
                        {p.status === "pending" && <span className="block text-sm text-[var(--ink-faint)]">Pedida para {p.hours} horas</span>}
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="ld-chip" data-tone={PERMIT[p.status].tone}>
                          {p.status === "pending" && p.side === "pro" ? "Te la piden" : PERMIT[p.status].label}
                        </span>
                        {p.status === "pending" && p.side === "pro" && <PermitDecide id={p.id} />}
                        {(p.status === "granted" || (p.status === "pending" && p.side === "member")) && <PermitStop id={p.id} />}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {!isAmante && (
                <Fold name="camara" tone="pink" title="Pedir la cámara" hint={people.length ? "Ella decide si se enciende" : "Aún no hay nadie a quien pedírsela"}>
                  {people.length ? <AskCameraForm partners={people} /> : <p className="text-[var(--ink-soft)]">Hace falta una Amante con match dentro del palacio.</p>}
                </Fold>
              )}

              <Fold name="camara" open={cameraContexts.length > 0 && open("camara")} tone="pink" title="Grabar" hint={cameraContexts.length ? "La cámara de tu dispositivo, dentro de la app" : isAmante ? "Firma antes tu convenio en La Bóveda Roja" : "Se abre cuando ella concede la cámara"}>
                {cameraContexts.length ? (
                  <RedCamera contexts={cameraContexts} practices={practiceOptions} note={STORAGE_NOTE} />
                ) : (
                  <p className="max-w-[62ch] text-[var(--ink-soft)]">
                    {isAmante ? "Para guardar material hace falta tu convenio firmado. Está en La Bóveda Roja, la sala siguiente." : "Sin permiso de cámara vivo no hay botón de grabar. Pídela arriba y espera su respuesta."}
                  </p>
                )}
              </Fold>

              <Fold name="camara" tone="lilac" title="Guía de rodaje" hint="Del trípode a la luz, en ocho pasos" value={FILMING_GUIDE.length}>
                <GuideBlocks blocks={FILMING_GUIDE} name="rodaje" />
              </Fold>
              {isAmante && (
                <Fold name="camara" tone="lilac" title="La pieza ideal" hint="Personaje, tres actos y lo que te identifica" value={PIECE_GUIDE.length}>
                  <GuideBlocks blocks={PIECE_GUIDE} name="pieza" />
                </Fold>
              )}
            </div>,
          )}

          {/* ── 5 · La Bóveda Roja ── */}
          {sala(
            "boveda",
            isAmante ? liveOwn.length : visible.length,
            isAmante ? (
              <div className="grid gap-3">
                <Fold name="boveda" open={!convention} tone="lilac" shine="safe" title="Tu convenio con la casa" hint={convention ? `Firmado el ${day.format(new Date(convention.signedAt))}` : "Sin firmar: léelo entero"}>
                  {convention ? (
                    <div className="grid gap-3" data-convention="signed">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="ld-chip !whitespace-normal" data-tone={convention.check.intact ? "ok" : "live"}>
                          {convention.check.intact ? "Comprobado: el texto coincide con su huella" : "Atención: el registro no coincide con su huella"}
                        </span>
                      </p>
                      <p className="text-sm text-[var(--ink-faint)]">
                        Huella SHA-256: <span className="data [overflow-wrap:anywhere]">{convention.documentSha256}</span>
                      </p>
                      <pre className="pal-card max-h-72 overflow-auto whitespace-pre-wrap p-4 font-sans text-sm leading-relaxed text-[var(--ink-soft)]" tabIndex={0} aria-label="Texto del convenio firmado">
                        {convention.document}
                      </pre>
                      <div className="ld-actions">
                        <ConventionRevoke />
                      </div>
                    </div>
                  ) : draft ? (
                    <div data-convention="draft">
                      <ConventionSign draft={draft} />
                    </div>
                  ) : null}
                </Fold>

                {pendingRequests.length > 0 && (
                  <Fold name="boveda" open tone="ferrari" title="Te piden una copia" hint="Solo tú puedes regalar lo que habéis creado" value={pendingRequests.length}>
                    <ul className="grid gap-2.5">
                      {pendingRequests.map((r) => (
                        <li key={r.id} className="pal-card flex flex-wrap items-center justify-between gap-2 p-3.5">
                          <span>
                            {r.otherName} <span className="text-[var(--ink-faint)]">@{r.otherAlias}</span>
                          </span>
                          <RequestDecide id={r.id} />
                        </li>
                      ))}
                    </ul>
                  </Fold>
                )}

                <Fold name="boveda" open={!!convention && ownMedia.length > 0} tone="pink" title="Tus piezas" hint="Tú decides quién ve cada una y cuántos días" value={ownMedia.length}>
                  {ownMedia.length === 0 ? (
                    <p className="max-w-[62ch] text-[var(--ink-soft)]">Tu bóveda está vacía. Graba tu primera pieza en La Cámara.</p>
                  ) : (
                    <ul className="grid gap-3">
                      {ownMedia.map((m) => (
                        <li key={m.id} className="pal-card grid gap-3 p-4" data-piece={m.status}>
                          <div className="flex gap-3">
                            <div className={s.thumb}>
                              <JewelArt seed={m.seed} className="h-full w-full" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold leading-tight [overflow-wrap:anywhere]">{m.title}</p>
                              <p className="mt-1 text-sm text-[var(--ink-faint)]">
                                {m.persona && <>{m.persona} · </>}
                                <span className="data">{clock(m.durationS)}</span> · {m.withName ? `con ${m.withName}` : "tú sola"} · {day.format(new Date(m.createdAt))}
                              </p>
                              {m.status === "hidden" && (
                                <p className="ld-chip mt-2 !whitespace-normal" data-tone="warn">
                                  Oculta por dirección: {m.hiddenReason || "incumple las reglas de la casa"}
                                </p>
                              )}
                            </div>
                          </div>
                          {m.grants.filter((g) => g.live).length > 0 && (
                            <ul className="grid gap-2 border-t border-white/10 pt-3">
                              {m.grants
                                .filter((g) => g.live)
                                .map((g) => (
                                  <li key={g.viewerAlias} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                    <span>
                                      La ve {g.viewerName} hasta el {day.format(new Date(g.expiresAt))}
                                      {g.gifted && <span className="ld-chip ml-2" data-tone="ok">Regalada</span>}
                                    </span>
                                    <GrantButtons mediaId={m.id} alias={g.viewerAlias} gifted={g.gifted} />
                                  </li>
                                ))}
                            </ul>
                          )}
                          {m.status === "active" && <OpenPieceForm mediaId={m.id} audience={audience} />}
                          <div className="ld-actions">
                            <WithdrawPieceButton mediaId={m.id} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Fold>
                <p className="max-w-[66ch] text-sm text-[var(--ink-faint)]">
                  {STORAGE_NOTE} Para la portada y los adelantos de tu perfil tienes el{" "}
                  <Link href="/studio/contenido" className="underline underline-offset-4">
                    Estudio de contenido
                  </Link>
                  ; montar estas piezas dentro de la app llegará con el almacén.
                </p>
              </div>
            ) : (
              <div className="grid gap-3">
                <p className="max-w-[62ch] text-[var(--ink-soft)]">
                  Aquí está lo que ella ha querido abrirte. Cada pieza tiene fecha de cierre, y solo se ve mientras sigas dentro del palacio.
                </p>
                {visible.length === 0 ? (
                  <p className="pal-card max-w-[62ch] p-4 text-[var(--ink-soft)]" data-vault-empty>
                    Todavía no te han abierto nada. Lo que se graba es de ella: no se pide con prisa.
                  </p>
                ) : (
                  <ul className="grid gap-3" data-vault-open>
                    {visible.map((m) => (
                      <li key={m.id} className="pal-card flex gap-3 p-4">
                        <div className={s.thumb}>
                          <JewelArt seed={m.seed} className="h-full w-full" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold leading-tight [overflow-wrap:anywhere]">{m.title}</p>
                          <p className="mt-1 text-sm text-[var(--ink-faint)]">
                            {m.persona && <>{m.persona} · </>}de {m.proName} · <span className="data">{clock(m.durationS)}</span>
                          </p>
                          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                            <span className="ld-chip !whitespace-normal" data-tone="warn">
                              Se cierra el {day.format(new Date(m.expiresAt))}
                            </span>
                            {m.gifted && (
                              <span className="ld-chip" data-tone="ok">
                                Te la ha regalado
                              </span>
                            )}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {appearances.length > 0 && (
                  <Fold name="boveda" tone="lilac" title="Piezas en las que apareces" hint="Puedes retirar cualquiera cuando quieras" value={appearances.length}>
                    <ul className="grid gap-2.5">
                      {appearances.map((a) => (
                        <li key={a.id} className="pal-card flex flex-wrap items-center justify-between gap-2 p-3.5">
                          <span>
                            <span className="[overflow-wrap:anywhere]">{a.title}</span>
                            <span className="block text-sm text-[var(--ink-faint)]">
                              con {a.proName} · {day.format(new Date(a.createdAt))} · {a.opened ? "te la ha abierto" : "aún no te la ha abierto"}
                            </span>
                          </span>
                          <WithdrawPieceButton mediaId={a.id} />
                        </li>
                      ))}
                    </ul>
                  </Fold>
                )}

                <Fold name="boveda" tone="lilac" title="Pedir una copia de lo nuestro" hint="Solo ella puede regalarla" value={requests.length || null}>
                  {people.length ? <AskEverythingForm partners={people} /> : <p className="text-[var(--ink-soft)]">Hace falta una Amante con match dentro del palacio.</p>}
                  {requests.length > 0 && (
                    <ul className="mt-3 grid gap-2 text-sm">
                      {requests.map((r) => (
                        <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                          <span>A {r.otherName}</span>
                          <span className="ld-chip" data-tone={r.status === "granted" ? "ok" : r.status === "pending" ? "warn" : undefined}>
                            {r.status === "granted" ? "Te lo ha regalado" : r.status === "pending" ? "Esperando su respuesta" : "Ha preferido guardarlo"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Fold>
                <p className="max-w-[66ch] text-sm text-[var(--ink-faint)]">
                  Hoy la bóveda guarda la ficha y la huella de cada pieza. El vídeo se verá aquí cuando la casa conecte su almacén privado.
                </p>
              </div>
            ),
          )}

          {/* ── 6 · Las Reglas de la Casa ── */}
          {sala(
            "reglas",
            null,
            <div className="grid gap-3">
              <p className="pal-card max-w-[66ch] p-4 text-sm text-[var(--ink-soft)]" role="note">
                {NO_PRICE_NOTE} El índice de cada práctica mide cuánto exige, no cuánto cuesta.
              </p>
              <AgreementExplainer />
              <Excluded />
            </div>,
          )}
        </div>

        <div className="ld-actions mt-8">
          {!isAmante && (
            <Link href="/cupido" className="ld-btn" data-size="sm">
              Preguntar a Cupido
            </Link>
          )}
          <ExitRedoorButton />
        </div>
        <p className="mt-2 text-xs text-[var(--ink-faint)]">
          «Salir del Portal Rojo» retira tu consentimiento: borra las prácticas que marcaste y cierra tus propuestas abiertas. Para irte sin borrar nada, usa «Salir del
          palacio», arriba.
        </p>
      </main>
    </>
  );
}
