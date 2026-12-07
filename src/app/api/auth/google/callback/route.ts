import { NextResponse, type NextRequest } from "next/server";
import { OAUTH_COOKIE, completeGoogleLogin, googleConfigured } from "@/lib/auth/google";
import { gateDoor, gateHome, issuePass } from "@/lib/auth/portal-pass";
import { createSession, getViewer } from "@/lib/auth/session";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const fail = (msg: string) => {
    const res = NextResponse.redirect(new URL(`/entrar?error=${encodeURIComponent(msg)}`, origin));
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });
    return res;
  };
  if (!googleConfigured()) return fail("google_no_configurado");
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state) return fail("Google canceló el acceso.");
  const result = await completeGoogleLogin({ origin, code, state, cookie: req.cookies.get(OAUTH_COOKIE)?.value });
  const leave = (to: string) => {
    const res = NextResponse.redirect(new URL(to, origin));
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });
    return res;
  };
  if ("error" in result) return result.gate ? leave(`${gateDoor(result.gate)}?error=${encodeURIComponent(result.error)}`) : fail(result.error);
  if (result.gate) {
    // Volver a identificarse en una puerta: tiene que ser la misma cuenta que ya tiene la sesión abierta.
    const viewer = await getViewer();
    if (!viewer || viewer.id !== result.userId) return leave(`${gateDoor(result.gate)}?error=${encodeURIComponent("Esa no es la cuenta con la que has entrado en AFRODITAS.")}`);
    await issuePass(result.gate, result.userId);
    return leave(gateHome(result.gate));
  }
  await createSession(result.userId);
  const res = NextResponse.redirect(new URL("/feed", origin));
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });
  return res;
}
