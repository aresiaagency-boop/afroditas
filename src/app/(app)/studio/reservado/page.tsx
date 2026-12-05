import type { Metadata } from "next";
import { ShineTitle } from "@/components/diamond";
import { VaultManager } from "@/components/experiences/vault-manager";
import { requireRole } from "@/lib/auth/session";
import { listVault, vaultAudience } from "@/lib/repos/experiences";

export const metadata: Metadata = { title: "Reservado" };

export default async function VaultPage() {
  const viewer = await requireRole("professional");
  const [items, audience] = await Promise.all([listVault(viewer.id), vaultAudience(viewer.id)]);
  return (
    <div className="mx-auto max-w-3xl">
      <ShineTitle tone="diosa" className="text-4xl sm:text-5xl">
        Reservado <span className="display-italic">para quien tú digas</span>
      </ShineTitle>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Reservado: fotos y vídeos que tú abres a quien quieras y hasta el día que quieras. No están en tu galería. Solo puedes abrirlos a
        Amados con los que tengas match, y quitas el permiso cuando quieras, con un toque.
      </p>
      <div className="mt-6">
        <VaultManager
          audience={audience.map((a) => ({ userId: a.userId, displayName: a.displayName }))}
          items={items.map((i) => ({
            id: i.id, kind: i.kind, title: i.title, mediaSeed: i.mediaSeed,
            grants: i.grants.map((g) => ({ viewerId: g.viewerId, displayName: g.displayName, expiresAt: g.expiresAt, active: g.active })),
          }))}
        />
      </div>
    </div>
  );
}
