import { GUIDE_STEPS, SALA_NAME, type GuideStep } from "@/lib/redside/palace";
import s from "./palace.module.css";

/** El chambelán: una frase que dice por dónde seguir y un enlace a esa sala. Reglas fijas, no un modelo. */
export function Chamberlain({ guide }: { guide: GuideStep }) {
  return (
    <aside className={s.guide} aria-label="Tu chambelán" data-chamberlain={guide.sala}>
      <p className="eyebrow">Cupido, tu chambelán · asistente automático · propone, tú decides</p>
      <p className="mt-2 max-w-[60ch] text-lg leading-snug [text-wrap:pretty]">{guide.say}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <a href={`#sala-${guide.sala}`} className="pal-key text-sm">
          {guide.cta}
        </a>
        <span className="flex items-center gap-2 text-xs text-[var(--ink-faint)]">
          <span className={s.steps} aria-hidden="true">
            {Array.from({ length: GUIDE_STEPS }, (_, i) => (
              <i key={i} data-on={i < guide.step} />
            ))}
          </span>
          <span>
            Sala {guide.step} de {GUIDE_STEPS}: {SALA_NAME[guide.sala]}
          </span>
        </span>
      </div>
    </aside>
  );
}
