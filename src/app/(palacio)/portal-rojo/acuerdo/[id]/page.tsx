import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ShineTitle } from "@/components/diamond";
import { AgreementExplainer } from "@/components/redoor/agreement-explainer";
import { RevokeButton, SignForm } from "@/components/redoor/redoor-forms";
import { PalaceBar } from "@/components/palace/bar";
import { requirePalace } from "@/lib/auth/portal-pass";
import { getAgreement, redoorAccess } from "@/lib/repos/redoor";

export const metadata: Metadata = { title: "Acuerdo · El Portal Rojo" };

const when = (iso: string) => new Date(iso).toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Madrid" });

function Signature({ who, alias, at, hash }: { who: string; alias: string; at: string | null; hash: string | null }) {
  return (
    <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
      <dt className="eyebrow [overflow-wrap:anywhere]">
        {who} · @{alias}
      </dt>
      <dd className="mt-1.5">
        {at && hash ? (
          <>
            <span className="ld-chip !whitespace-normal" data-tone="ok">
              Firmó el {when(at)}
            </span>
            <span className="data mt-2 block break-all text-xs text-[var(--ink-faint)]">{hash}</span>
          </>
        ) : (
          <span className="ld-chip" data-tone="warn">
            Sin firmar
          </span>
        )}
      </dd>
    </div>
  );
}

export default async function AgreementPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePalace();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  // Solo las dos partes: para cualquier otra persona este acuerdo no existe.
  const a = await getAgreement(id, viewer.id);
  if (!a) notFound();
  const access = await redoorAccess(viewer.id);
  const mineSigned = a.side === "member" ? !!a.memberSignature : !!a.proSignature;
  const state = a.revokedAt ? "Retirado: ya no vale" : a.inForce ? "Firmado por los dos" : mineSigned ? "Falta su firma" : "Falta tu firma";

  return (
    <>
      <PalaceBar />
      <main id="contenido" className="ld-main mx-auto max-w-3xl">
      <p className="eyebrow">
        <Link href="/portal-rojo" className="underline-offset-4 hover:underline">
          El Portal Rojo
        </Link>{" "}
        · acuerdo con {a.otherName}
      </p>
      <ShineTitle tone="safe" className="mt-3 text-4xl leading-[1.04] sm:text-5xl">
        Acuerdo
      </ShineTitle>
      <p className="mt-4 flex flex-wrap items-center gap-2">
        <span className="ld-chip" data-tone={a.revokedAt ? undefined : a.inForce ? "ok" : "warn"} data-agreement-state>
          {state}
        </span>
        <span className="ld-chip" data-tone={a.check.intact ? "ok" : "live"} data-agreement-check>
          {a.check.intact ? "Comprobado: el texto coincide con su huella" : "Atención: el registro no coincide con su huella"}
        </span>
      </p>
      {a.revokedAt && (
        <p className="mt-3 text-sm text-[var(--ink-soft)]">
          {a.revokedByMe ? "Lo retiraste tú" : `Lo retiró ${a.otherName}`} el {when(a.revokedAt)}. Desde ese momento no vale para ninguno de los dos.
        </p>
      )}

      <section aria-labelledby="doc-h" className="ld-xp mt-7 p-5 sm:p-6">
        <h2 id="doc-h" className="eyebrow">
          Texto que se firma
        </h2>
        <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-[0.95rem] leading-relaxed" data-agreement-document>
          {a.document}
        </pre>
      </section>

      <section aria-labelledby="hash-h" className="mt-6">
        <h2 id="hash-h" className="eyebrow">
          Huella SHA-256 del texto
        </h2>
        <p className="data mt-2 break-all rounded-2xl bg-white/5 p-3.5 text-sm ring-1 ring-white/10" data-agreement-hash>
          {a.documentSha256}
        </p>
        <p className="mt-1.5 text-xs text-[var(--ink-faint)]">Creado el {when(a.createdAt)}. Si alguien cambiara una sola letra del texto, esta huella dejaría de coincidir.</p>
      </section>

      <section aria-labelledby="sign-h" className="mt-6">
        <h2 id="sign-h" className="eyebrow">
          Firmas
        </h2>
        <dl className="mt-2 grid gap-3 sm:grid-cols-2">
          <Signature who="Amado" alias={a.memberAlias} at={a.memberSignedAt} hash={a.memberSignature} />
          <Signature who="Amante" alias={a.proAlias} at={a.proSignedAt} hash={a.proSignature} />
        </dl>
        {a.seal && (
          <p className="mt-3 text-xs text-[var(--ink-faint)]">
            Sello del servidor: <span className="data break-all">{a.seal}</span>
          </p>
        )}
      </section>

      {!a.revokedAt && !mineSigned && (
        <section aria-labelledby="me-h" className="ld-xp mt-7 p-5 sm:p-6">
          <h2 id="me-h" className="display text-2xl">
            Tu firma
          </h2>
          {access?.open ? (
            <div className="mt-4">
              <SignForm agreementId={a.id} />
            </div>
          ) : (
            <p className="mt-3 text-sm text-[var(--ink-soft)]">Para firmar tienes que tener El Portal Rojo abierto en tu cuenta.</p>
          )}
        </section>
      )}

      {!a.revokedAt && (
        <p className="mt-6 flex flex-wrap items-center gap-3 text-sm text-[var(--ink-soft)]">
          <RevokeButton agreementId={a.id} />
          <span>Puedes retirarlo cuando quieras, sin dar motivos.</span>
        </p>
      )}

      <div className="mt-8 grid gap-3">
        <AgreementExplainer />
      </div>
      </main>
    </>
  );
}
