"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { mountSparks, type EyeTrack, type SparkHandle } from "./spark-engine";
import s from "./goddess-hero.module.css";

/** Segundo del vídeo en que el torbellino empieza a formar a la diosa: desde ahí se repite cada ciclo. */
const REFORM_FROM = 3.6;
/** Cada cuánto se deshace y se vuelve a formar, en milisegundos. */
const CYCLE_MS = 24000;
/**
 * Ritmo de la animación (dueña, 2026-12-07): lenta. El vídeo y los diamantes van al 60 % de su velocidad y se
 * dibujan 30 fotogramas por segundo en vez de 60: se mueve con calma y deja el procesador libre para la página.
 */
const TEMPO = 0.6;
const FPS = 30;
/**
 * Los ojos en `public/hero/diosa.*`, medidos sobre el vídeo: se encienden en el segundo 7,5 y la cabeza
 * termina de asentarse en el 10. Son lo único que no es rosa: dos esmeraldas.
 */
const EYES: EyeTrack = {
  from: [[0.6648, 0.2966], [0.711, 0.2848]],
  to: [[0.6703, 0.3024], [0.7127, 0.2868]],
  onAt: 7.5,
  settleAt: 10,
  radius: 0.016,
};

/**
 * Portada viva. El emblema de Ishtar estalla en diamantes rosa, los diamantes forman un portal y, dentro,
 * a la diosa, con dos esmeraldas por ojos. Huyen del puntero, se deshacen al tocar y vuelven a formarla.
 * Sin JavaScript, sin WebGL2 o con «reducir movimiento» queda la imagen fija de la diosa.
 */
export function GoddessHero({ children }: { children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const engine = useRef<SparkHandle | null>(null);
  const [live, setLive] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);

  useEffect(() => {
    const host = stage.current;
    const cv = canvas.current;
    const vid = video.current;
    if (!host || !cv || !vid) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Con «ahorro de datos» tampoco se descarga el vídeo: queda la imagen fija.
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;

    const boot = (): (() => void) => {
      let gaveUp = false;
      vid.defaultPlaybackRate = TEMPO;
      vid.playbackRate = TEMPO;
      const handle = mountSparks(cv, vid, {
        tempo: TEMPO,
        fps: FPS,
        // Retícula más fina en pantallas estrechas: la figura es más pequeña y necesita el mismo detalle.
        step: host.clientWidth < 640 ? 3.4 : 4.2,
        // El mismo valor que `--anchor` en la hoja de estilos: a la derecha en ancho, centrada en estrecho.
        anchorX: () => (window.matchMedia("(min-width: 80rem)").matches ? 0.72 : 0.5),
        eyes: EYES,
        // Equipo sin fuerza para moverla: se para y vuelve la imagen fija.
        onGiveUp: () => {
          engine.current?.stop();
          vid.pause();
          gaveUp = true;
          setLive(false);
        },
      });
      if (!handle) return () => {};
      engine.current = handle;

      let visible = true;
      let waitReady = 0;
      const play = () => void vid.play().catch(() => undefined);
      const sync = () => {
        if (gaveUp) return;
        if (visible && !pausedRef.current) {
          handle.start();
          if (!vid.ended) play();
        } else {
          handle.stop();
          vid.pause();
        }
      };
      const whenReady = () => {
        if (handle.ready()) setLive(true);
        else waitReady = window.setTimeout(whenReady, 120);
      };
      const onData = () => {
        sync();
        whenReady();
      };
      if (vid.readyState >= 2) onData();
      else {
        vid.addEventListener("loadeddata", onData, { once: true });
        // El vídeo no se pide hasta saber que se va a animar.
        vid.preload = "auto";
        vid.load();
      }

      const reform = () => {
        handle.burst();
        vid.currentTime = REFORM_FROM;
        play();
      };
      const cycle = window.setInterval(() => {
        if (visible && !gaveUp && !pausedRef.current && vid.ended) reform();
      }, CYCLE_MS);

      const seen = new IntersectionObserver(([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        sync();
      });
      seen.observe(host);

      const move = (e: PointerEvent) => handle.point(e.clientX, e.clientY);
      const leave = () => handle.point(null);
      const down = (e: PointerEvent) => {
        if ((e.target as HTMLElement).closest("a, button")) return;
        handle.point(e.clientX, e.clientY);
        if (!pausedRef.current && !gaveUp) reform();
      };
      const near = (e: Event) => {
        if ((e.target as HTMLElement).closest?.("a")) handle.pulse();
      };
      const section = host.parentElement ?? host;
      section.addEventListener("pointermove", move);
      section.addEventListener("pointerleave", leave);
      section.addEventListener("pointerdown", down);
      section.addEventListener("pointerover", near);
      section.addEventListener("focusin", near);

      return () => {
        window.clearInterval(cycle);
        window.clearTimeout(waitReady);
        seen.disconnect();
        vid.removeEventListener("loadeddata", onData);
        section.removeEventListener("pointermove", move);
        section.removeEventListener("pointerleave", leave);
        section.removeEventListener("pointerdown", down);
        section.removeEventListener("pointerover", near);
        section.removeEventListener("focusin", near);
        handle.destroy();
        engine.current = null;
      };
    };

    // La portada tiene que responder antes que la animación: el motor y el vídeo esperan a que el navegador esté libre.
    let dispose = () => {};
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(() => void (dispose = boot()), { timeout: 2000 })
      : window.setTimeout(() => void (dispose = boot()), 300);
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      window.clearTimeout(idle);
      dispose();
    };
  }, []);

  function toggle() {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    const vid = video.current;
    if (next) {
      engine.current?.stop();
      vid?.pause();
    } else {
      engine.current?.start();
      if (vid && !vid.ended) void vid.play().catch(() => undefined);
    }
  }

  return (
    <section className={s.hero} data-live={live ? "true" : undefined}>
      <div
        ref={stage}
        className={s.stage}
        role="img"
        aria-label="La diosa de AFRODITAS: la estrella de Ishtar estalla en diamantes rosa que forman un portal y, dentro, a una diosa de ojos esmeralda que tiende la mano"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen fija de respaldo, ya optimizada; es además el póster del vídeo */}
        <img className={s.poster} src="/hero/diosa.jpg" alt="" width={1280} height={720} fetchPriority="high" />
        <video ref={video} className={s.video} muted playsInline preload="none" poster="/hero/diosa.jpg" aria-hidden="true" tabIndex={-1}>
          <source src="/hero/diosa.webm" type="video/webm" />
          <source src="/hero/diosa.mp4" type="video/mp4" />
        </video>
        <canvas ref={canvas} className={s.sparks} aria-hidden="true" />
      </div>
      <div className={s.copy}>{children}</div>
      {live && (
        <button type="button" className={s.pause} onClick={toggle} aria-pressed={paused}>
          {paused ? "Reanudar animación" : "Pausar animación"}
        </button>
      )}
    </section>
  );
}
