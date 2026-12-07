import { Fold } from "@/components/diamond";
import type { GuideBlock } from "@/lib/redside/palace";

/** Una guía en pliegues: cada apartado se abre solo y cierra al anterior. */
export function GuideBlocks({ blocks, name }: { blocks: readonly GuideBlock[]; name: string }) {
  return (
    <div className="grid gap-2.5">
      {blocks.map((b) => (
        <Fold key={b.title} name={name} tone="lilac" title={b.title} hint={b.hint}>
          <ul className="grid max-w-[64ch] list-disc gap-2 pl-5 text-[var(--ink-soft)] marker:text-[var(--gold)]">
            {b.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Fold>
      ))}
    </div>
  );
}
