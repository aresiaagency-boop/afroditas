"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { confirmAdult } from "@/app/actions";
import { LiquidDiamondButton } from "@/components/diamond";
import { ADULT_COOKIE, ADULT_MAX_AGE } from "@/lib/auth/cookies";
import { IshtarStar } from "./ishtar-star";
import s from "./visitor.module.css";

/**
 * Declaración de mayoría de edad. No sustituye a la verificación independiente de las profesionales.
 *
 * Va siempre en el HTML y está a la vista desde el primer pintado. Para quien ya la aceptó la oculta la
 * hoja de estilos con `html[data-adult="1"]`, que el guion del `<head>` pone leyendo la cookie antes de
 * pintar: así la portada puede servirse estática, sin parpadeo para unos ni contenido a la vista para otros.
 */
const never = () => () => {};
/** Lo que dejó el guion del `<head>`. En el servidor no se sabe: la puerta sale abierta. */
const alreadyAdult = () => document.documentElement.dataset.adult === "1";

export function AgeGate() {
  const gate = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [accepted, setAccepted] = useState(false);
  const [, start] = useTransition();
  // Para quien ya la aceptó, la hoja de estilos la oculta desde el primer pintado; al hidratar, el diálogo deja además de constar como abierto.
  const closed = useSyncExternalStore(never, alreadyAdult, () => false) || accepted;

  // Con la puerta abierta, el resto de la página no recibe foco ni lo anuncian los lectores de pantalla.
  useEffect(() => {
    const el = gate.current;
    if (!el || closed) return;
    const rest = [...(el.parentElement?.children ?? [])].filter((node) => node !== el);
    rest.forEach((node) => node.setAttribute("inert", ""));
    el.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    return () => rest.forEach((node) => node.removeAttribute("inert"));
  }, [closed]);

  function accept() {
    const root = document.documentElement;
    const cookie = `${ADULT_COOKIE}=1; path=/; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    // La puerta se abre al momento. El servidor escribe la misma cookie y, si hay sesión, registra la declaración.
    document.cookie = `${cookie}; max-age=${ADULT_MAX_AGE}`;
    root.dataset.adult = "1";
    setAccepted(true);
    start(async () => {
      try {
        await confirmAdult();
      } catch {
        // Sin confirmación del servidor la declaración no cuenta: la puerta vuelve.
        document.cookie = `${cookie}; max-age=0`;
        delete root.dataset.adult;
        setAccepted(false);
      }
    });
  }

  return (
    <div ref={gate} className={s.gate}>
      <dialog open={!closed} className="ld-modal ld-plasma" aria-modal="true" aria-labelledby={titleId}>
        <div className="relative max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-8">
          <h2 id={titleId} className="display text-3xl">
            Solo para adultos
          </h2>
          <div className="mt-4">
            <div className="mb-4 flex items-center gap-4">
              <IshtarStar size={76} />
              <p className="eyebrow leading-relaxed">
                AFRODITAS
                <br />
                Ishtar · El deseo intenso
              </p>
            </div>
            <p className="text-[var(--ink-soft)]">
              AFRODITAS muestra contenido erótico y sexual explícito, y perfiles de Amantes que ofrecen experiencias eróticas y de compañía. Para entrar
              debes tener 18 años o más y ser mayor de edad en tu país.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <LiquidDiamondButton variant="primary" onClick={accept}>
                Tengo 18 años o más
              </LiquidDiamondButton>
              <a className="ld-btn" data-variant="ghost" href="https://www.google.com" rel="noreferrer">
                Salir
              </a>
            </div>
            <p className="mt-5 text-xs text-[var(--ink-faint)]">
              Al entrar aceptas que este sitio está etiquetado como contenido restringido a adultos (RTA).
            </p>
          </div>
        </div>
      </dialog>
    </div>
  );
}
