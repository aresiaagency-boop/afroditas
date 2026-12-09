import "server-only";
import { configured, type AmanteFacts } from "@/lib/finance/morgan";
import { madridMonthStart } from "@/lib/finance/settlement";
import { financeSummary, getGoal, keyFigures, listOwnOffers } from "./finance";
import { amanteShares, getSettings, plansWeekNet } from "./morgan";

/** Las cifras de una Amante que Morgan usa. Solo las suyas. */
export async function morganFacts(proId: string, name: string): Promise<AmanteFacts> {
  const [summary, goal, figures, offers, shares, week, settings] = await Promise.all([
    financeSummary(proId, madridMonthStart()), getGoal(proId), keyFigures(proId), listOwnOffers(proId), amanteShares(proId), plansWeekNet(proId), getSettings(),
  ]);
  return {
    name,
    monthCents: summary.plans.monthCents,
    weekCents: week + shares.weekCents,
    goalCents: goal,
    offeredKinds: offers.filter((o) => o.status !== "retired").map((o) => o.kind.id),
    topKind: figures.topKind?.name ?? null,
    confirmed: figures.confirmed,
    sharePendingCents: shares.pendingCents,
    sharePaidCents: shares.paidCents,
    shareActive: !!settings.activeSince && configured(settings),
  };
}
