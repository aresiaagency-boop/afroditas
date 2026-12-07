import { NextResponse, type NextRequest } from "next/server";
import { OAUTH_COOKIE, beginGoogleLogin, googleConfigured } from "@/lib/auth/google";
import { isGate } from "@/lib/auth/portal-pass";
import { rateLimit } from "@/lib/security/ratelimit";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  if (!googleConfigured()) return NextResponse.redirect(new URL("/entrar?error=google_no_configurado", origin));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  if (!(await rateLimit(`oauth:${ip}`, 20, 600)).allowed) return NextResponse.redirect(new URL("/entrar?error=demasiados_intentos", origin));
  const gate = req.nextUrl.searchParams.get("puerta");
  const { url, cookie } = await beginGoogleLogin(origin, { gate: isGate(gate) ? gate : undefined });
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_COOKIE, cookie, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/auth/google", maxAge: 600 });
  return res;
}
