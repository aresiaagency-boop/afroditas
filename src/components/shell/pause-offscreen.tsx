"use client";

import { useEffect } from "react";

/** Todo lo que se anima sin parar. Las gemas se vigilan por tira, para que su latido escalonado no se descoloque. */
const ANIMATED = [
  ".shine",
  ".polaris",
  '[role="img"]:has(.ld-gem)',
  ".ld-chip:has(> .ld-gem)",
  ".ld-ember",
  ".ld-beat",
  ".ld-pulse",
  ".ld-safe",
  '.ld-btn[data-variant="rose"]',
  '.ld-btn[data-variant="diamond"]',
  "svg:has(.ishtar-flame)",
].join(",");

/**
 * Pausa las animaciones continuas de lo que no está en pantalla y las reanuda al volver, en la misma
 * fase que llevarían si nunca se hubieran parado (se restaura su instante de inicio). No cambia nada
 * de lo que se ve: solo deja de trabajar por lo que nadie mira. Sin JavaScript todo se anima como siempre.
 */
export function PauseOffscreen() {
  useEffect(() => {
    if (!("IntersectionObserver" in window) || !("getAnimations" in Element.prototype)) return;
    const starts = new WeakMap<Animation, number>();
    const endless = (el: Element) => el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations === Infinity);

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          for (const a of endless(entry.target)) {
            if (entry.isIntersecting) {
              if (a.playState !== "paused") continue;
              const start = starts.get(a);
              a.play();
              if (start !== undefined) a.startTime = start;
            } else if (a.playState === "running" && typeof a.startTime === "number") {
              starts.set(a, a.startTime);
              a.pause();
            }
          }
        }
      },
      { rootMargin: "160px" },
    );

    const each = (node: Node, fn: (el: Element) => void) => {
      if (!(node instanceof Element)) return;
      if (node.matches(ANIMATED)) fn(node);
      node.querySelectorAll(ANIMATED).forEach(fn);
    };
    each(document.body, (el) => io.observe(el));
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        r.removedNodes.forEach((n) => each(n, (el) => io.unobserve(el)));
        r.addedNodes.forEach((n) => each(n, (el) => io.observe(el)));
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);
  return null;
}
