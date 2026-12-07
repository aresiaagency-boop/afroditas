/**
 * Comprueba el acceso con Google y las dos puertas (El Portal Rojo y Tus Finanzas) en un servidor en MODO REAL:
 * con DATABASE_URL, GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET puestos y sin ALLOW_DEMO_LOGIN.
 *
 *   BASE_URL=http://localhost:3200 AUTH_SECRET=… npm run auth:check
 *
 * Llega hasta donde se puede sin una cuenta de Google de verdad: la ida a Google con sus parámetros, el rechazo de
 * una vuelta manipulada y que las puertas no regalan el pase. El intercambio final del código lo hace Google:
 * eso se prueba entrando a mano (docs/PUESTA_EN_MARCHA_GOOGLE.md, paso 6).
 * Las sesiones de prueba son de las cuentas de ejemplo (`npm run db:seed-demo`): no lo uses contra producción.
 */
import { SignJWT } from "jose";
const B = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
if (!process.env.AUTH_SECRET) {
  console.error("Falta AUTH_SECRET: el mismo que usa el servidor que se comprueba (sirve para fabricar una sesión de prueba).");
  process.exit(2);
}
const out = [];
const check = (name, ok, detail = "") => { out.push(ok); console.log(ok ? "PASS" : "FAIL", name, detail ? `— ${detail}` : ""); };
const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
const session = async (id) => `afr_session=${await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(id).setIssuedAt().setExpirationTime("1h").sign(secret)}; afr_adult=1`;
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const get = (path, headers = {}) => fetch(B + path, { redirect: "manual", headers });
const post = (path, headers = {}, body) => fetch(B + path, { method: "POST", redirect: "manual", headers: { origin: B, ...headers }, body });

// 1. Acceso
const entrar = await (await get("/entrar", { cookie: "afr_adult=1" })).text();
check("la página de entrada ofrece Google y no el acceso de demostración", /Google/.test(entrar) && !/api\/auth\/demo/.test(entrar));
const demo = await post("/api/auth/demo", { "content-type": "application/x-www-form-urlencoded" }, "role=admin");
check("el acceso de demostración no existe en modo real", demo.status === 404, `HTTP ${demo.status}`);

// 2. Ida a Google
const start = await get("/api/auth/google");
const loc = new URL(start.headers.get("location") ?? "http://x");
const p = loc.searchParams;
check("«Entrar con Google» lleva a accounts.google.com", start.status >= 300 && start.status < 400 && loc.origin + loc.pathname === "https://accounts.google.com/o/oauth2/v2/auth", loc.origin + loc.pathname);
check("pide solo identidad y correo, con código, PKCE, state y nonce", p.get("response_type") === "code" && p.get("scope") === "openid email" && p.get("code_challenge_method") === "S256" && (p.get("code_challenge") ?? "").length >= 43 && (p.get("state") ?? "").length >= 20 && (p.get("nonce") ?? "").length >= 20);
check("la dirección de vuelta es APP_URL + /api/auth/google/callback", (p.get("redirect_uri") ?? "").endsWith("/api/auth/google/callback"), p.get("redirect_uri"));
const setCookie = start.headers.get("set-cookie") ?? "";
check("guarda el estado en una cookie HttpOnly limitada a /api/auth/google", /afr_oauth=/.test(setCookie) && /HttpOnly/i.test(setCookie) && /Path=\/api\/auth\/google/i.test(setCookie));
const oauthCookie = setCookie.split(";")[0];

// 3. Vuelta manipulada
const bad = await get(`/api/auth/google/callback?code=x&state=otro`, { cookie: oauthCookie });
check("una vuelta con otro «state» se rechaza y no abre sesión", (bad.headers.get("location") ?? "").includes("/entrar?error=") && !/afr_session=/.test(bad.headers.get("set-cookie") ?? ""), decodeURIComponent(bad.headers.get("location") ?? ""));
const nocookie = await get(`/api/auth/google/callback?code=x&state=${p.get("state")}`);
check("una vuelta sin la cookie de estado se rechaza", (nocookie.headers.get("location") ?? "").includes("/entrar?error="));
const cancelled = await get(`/api/auth/google/callback?error=access_denied`, { cookie: oauthCookie });
check("si la persona cancela en Google, vuelve a la entrada sin sesión", (cancelled.headers.get("location") ?? "").includes("/entrar?error="));

// 4. Puertas: con Google activo no se regala el pase, se manda a Google
const adrian = await session(uid(50));
const valeria = await session(uid(10));
const portal = await post("/api/auth/portal", { cookie: adrian });
check("la puerta de El Portal Rojo manda a Google y no da el pase directamente", (portal.headers.get("location") ?? "").endsWith("/api/auth/google?puerta=portal") && !/afr_portal=/.test(portal.headers.get("set-cookie") ?? ""), portal.headers.get("location"));
const fin = await post("/api/auth/finanzas", { cookie: valeria });
check("la puerta de Tus Finanzas manda a Google y no da el pase directamente", (fin.headers.get("location") ?? "").endsWith("/api/auth/google?puerta=finanzas") && !/afr_finanzas=/.test(fin.headers.get("set-cookie") ?? ""), fin.headers.get("location"));
const finMember = await post("/api/auth/finanzas", { cookie: adrian });
check("un Amado no llega a la puerta de Tus Finanzas", (finMember.headers.get("location") ?? "").includes("/feed"));
const gateStart = await get("/api/auth/google?puerta=portal", { cookie: adrian });
const gateCookie = (gateStart.headers.get("set-cookie") ?? "").split(";")[0];
const gateBad = await get(`/api/auth/google/callback?code=x&state=otro`, { cookie: `${adrian}; ${gateCookie}` });
check("una vuelta fallida desde una puerta devuelve a esa puerta, sin pase", (gateBad.headers.get("location") ?? "").includes("/portal-rojo/entrada?error=") && !/afr_portal=/.test(gateBad.headers.get("set-cookie") ?? ""), decodeURIComponent(gateBad.headers.get("location") ?? ""));

// 5. Sin pase no se entra
const inside = await get("/portal-rojo", { cookie: adrian });
check("con sesión pero sin pase, el palacio manda a su puerta", (inside.headers.get("location") ?? "").includes("/portal-rojo/entrada"), inside.headers.get("location"));
const health = await (await get("/api/health")).json();
check("la app corre sobre PostgreSQL, sin simulación", health.database === "postgres" && health.simulation === false, JSON.stringify(health));
console.log(`\n${out.filter(Boolean).length}/${out.length}`);
process.exit(out.every(Boolean) ? 0 : 1);
