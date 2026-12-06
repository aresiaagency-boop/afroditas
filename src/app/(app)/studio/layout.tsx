import { StudioTabs } from "@/components/studio/studio-tabs";
import { requireRole } from "@/lib/auth/session";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireRole("professional");
  return (
    <div>
      <p className="eyebrow [overflow-wrap:anywhere]">Tu panel · @{viewer.alias}</p>
      <div className="mt-3">
        <StudioTabs />
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}
