"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const clock = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Madrid" });

/**
 * «En vivo»: vuelve a pedir los datos cada medio minuto mientras la pestaña está a la vista y dice de qué hora son.
 * No hay conexión abierta ni nada que gaste con la pestaña en segundo plano.
 */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      setAt(clock.format(new Date()));
    };
    const first = window.setTimeout(() => setAt(clock.format(new Date())), 0);
    const timer = window.setInterval(tick, seconds * 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router, seconds]);
  return (
    <p className="flex items-center gap-2 text-xs text-[var(--ink-faint)]" role="status" data-live-clock>
      <span className="ld-beat" aria-hidden="true" />
      En vivo{at ? <> · datos de las <span className="data">{at}</span></> : null} · se actualiza cada {seconds} segundos
    </p>
  );
}
