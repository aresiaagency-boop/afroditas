import type { Metadata } from "next";
import { VaultManager } from "@/components/experiences/vault-manager";
import { requireRole } from "@/lib/auth/session";
import { listVault, vaultAudience } from "@/lib/repos/experiences";

export const metadata: Metadata = { title: "Reservado" };

export default async function VaultPage() {
  const viewer = await requireRole("professional");
  const [items, audience] = await Promise.all([listVault(viewer.id), vaultAudience(viewer.id)]);
  return (
    <div className="mx-auto max-w-3xl">
      <h2 className="display text-4xl">
        Reservado <span className="display-italic plasma-text">para quien tú digas</span>
      </h2>
      <p className="mt-2 max-w-xl text-[var(--ink-soft)]">
        Fotos y vídeos que no están en tu galería. Tú decides a qué Amado se los muestras, cuál y hasta cuándo. Retiras el permiso con un toque.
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
