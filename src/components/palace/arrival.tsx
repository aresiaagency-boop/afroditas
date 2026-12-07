"use client";

import { useEffect, useRef, useState } from "react";
import s from "./palace.module.css";

/**
 * La llegada: al cruzar la puerta se ve, una sola vez, cómo se abren las puertas de oro, el salón se vuelve rosa
 * y una luz roja lo llena todo. Después aparece el palacio. Con «reducir movimiento» o «ahorro de datos» no hay
 * vídeo: solo la luz roja. Siempre se puede saltar.
 */
export function Arrival() {
  const [phase, setPhase] = useState<"play" | "flash" | "done">("play");
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // La llegada es de una sola vez: se quita la marca de la dirección para que recargar no la repita.
    window.history.replaceState(null, "", window.location.pathname);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    let fallback = 0;
    if (calm) {
      fallback = window.setTimeout(() => setPhase("flash"), 0);
    } else {
      const v = video.current;
      void v?.play().catch(() => setPhase("flash"));
      // Si el vídeo no arranca en cuatro segundos (red lenta, formato no admitido), no se deja a nadie esperando.
      fallback = window.setTimeout(() => {
        if (!v || v.readyState < 2) setPhase("flash");
      }, 4000);
    }
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.clearTimeout(fallback);
      document.documentElement.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    if (phase !== "flash") return;
    const t = window.setTimeout(() => setPhase("done"), 1100);
    return () => window.clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase === "done") document.documentElement.style.overflow = "";
  }, [phase]);

  if (phase === "done") return null;
  return (
    <div className={s.arrival} data-phase={phase} data-arrival role="dialog" aria-label="Las puertas de El Portal Rojo se abren">
      {phase === "play" && (
        <>
          <video ref={video} muted playsInline preload="auto" poster="/palacio/puerta.jpg" onEnded={() => setPhase("flash")} onError={() => setPhase("flash")} aria-hidden="true">
            <source src="/palacio/llegada.webm" type="video/webm" />
            <source src="/palacio/llegada.mp4" type="video/mp4" />
          </video>
          <button type="button" className={`ld-btn ${s.skip}`} data-size="sm" onClick={() => setPhase("flash")}>
            Saltar
          </button>
        </>
      )}
    </div>
  );
}
