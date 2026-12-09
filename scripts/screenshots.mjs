// Evidencia visual para el Verifier: recorre las pantallas clave con cada rol de demostración.
// Uso: BASE_URL=http://localhost:3100 node scripts/screenshots.mjs [filtro]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { mkdir } from "node:fs/promises";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.env.OUT_DIR ?? "artifacts/screens";
const SCALE = Number(process.env.SCALE ?? 1);
const filter = process.argv[2];

const ROUTES = {
  anon: ["/", "/entrar", "/anunciate"],
  member: ["/", "/feed", "/explorar", "/afinidades", "/llamas", "/perfil/valeria.noir", "/perfil/isis.dorada", "/perfil/ishtar.rouge", "/mensajes", "/mensajes/00000000-0000-4000-8000-000000004050", "/colecciones", "/notificaciones", "/diosas", "/ajustes", "/cupido", "/portal-rojo/entrada", "/portal-rojo", "/portal-rojo/acuerdo/00000000-0000-4000-8000-000000007101", "/membresias", "/templos", "/templos/templo-de-venus-madrid", "/planes", "/pagos", "/contrato", "/precios", "/fantasias"],
  // Amado con paquete Oro (Mateo): la red de Templos, cerrada.
  "member-oro": ["/templos", "/membresias", "/portal-rojo/entrada", "/planes"],
  // Amado sin paquete (Iván): la invitación a El Portal Rojo, la escalera y la publicidad.
  "member-free": ["/feed", "/explorar", "/membresias", "/ajustes", "/perfil/nyx.sirena"],
  professional: ["/studio", "/studio/perfil", "/afinidades", "/llamas", "/studio/reservado", "/studio/agentes", "/studio/contenido", "/studio/conexiones", "/mensajes", "/portal-rojo/entrada", "/portal-rojo", "/membresias", "/studio/comisiones", "/studio/finanzas/entrada", "/studio/finanzas", "/pagos", "/studio/templos", "/templos", "/templos/casa-hathor-barcelona"],
  // La cuenta de un club: solo su panel.
  temple: ["/templo"],
  admin: ["/admin", "/admin/templos", "/admin/direccion", "/admin/finanzas", "/admin/facturacion", "/admin/publicidad", "/facturas/00000000-0000-4000-8000-000000007601", "/templos"],
};
const VIEWPORTS = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };

/**
 * El palacio de El Portal Rojo tiene pase propio. Su puerta se visita sin pase (con él redirige dentro);
 * el resto de sus páginas, con pase.
 */
async function palacePass(ctx, route) {
  // Lo mismo para «Tus Finanzas», la otra sección con puerta propia.
  for (const [home, cookie, api] of [["/portal-rojo", "afr_portal", "/api/auth/portal"], ["/studio/finanzas", "afr_finanzas", "/api/auth/finanzas"]]) {
    if (!route.startsWith(home)) continue;
    if (route === `${home}/entrada`) await ctx.clearCookies({ name: cookie });
    else if (!(await ctx.cookies(BASE)).some((c) => c.name === cookie)) await ctx.request.post(`${BASE}${api}`, { headers: { origin: BASE } });
  }
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const problems = [];

for (const [role, routes] of Object.entries(ROUTES)) {
  for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: SCALE, reducedMotion: "reduce" });
    await ctx.addCookies([{ name: "afr_adult", value: "1", url: BASE }]);
    const page = await ctx.newPage();
    page.on("console", (m) => m.type() === "error" && problems.push(`[${role}/${vpName}] console: ${m.text()}`));
    page.on("pageerror", (e) => problems.push(`[${role}/${vpName}] pageerror: ${e.message}`));
    if (role !== "anon") {
      await page.goto(`${BASE}/entrar`);
      await page.locator(`form:has(input[value="${role}"]) button`).click();
      await page.waitForLoadState("networkidle");
    }
    for (const route of routes) {
      if (filter && !route.includes(filter)) continue;
      await palacePass(ctx, route);
      const res = await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
      if (!res || res.status() >= 400) problems.push(`[${role}/${vpName}] ${route} → HTTP ${res?.status()}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (overflow > 1) problems.push(`[${role}/${vpName}] ${route} desborda ${overflow}px en horizontal`);
      const name = `${role}${route.replace(/[^a-z0-9]+/gi, "_")}-${vpName}.png`;
      await page.screenshot({ path: `${OUT}/${name}`, fullPage: true });
      console.log("ok", name);
    }
    await ctx.close();
  }
}
// La portada viva se captura aparte y con movimiento: el resto de capturas van con «reducir movimiento» y solo verían el póster.
if (!filter || "/".includes(filter) || "portada".includes(filter)) {
  for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: SCALE });
    await ctx.addCookies([{ name: "afr_adult", value: "1", url: BASE }]);
    const page = await ctx.newPage();
    page.on("console", (m) => m.type() === "error" && problems.push(`[portada viva/${vpName}] console: ${m.text()}`));
    page.on("pageerror", (e) => problems.push(`[portada viva/${vpName}] pageerror: ${e.message}`));
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    const live = await page.locator('section[data-live="true"]').waitFor({ timeout: 20000 }).then(() => true, () => false);
    if (!live) problems.push(`[portada viva/${vpName}] las chispas no arrancaron (¿vídeo sin descargar o sin decodificar?)`);
    else {
      await page.waitForTimeout(4600); // el vídeo va al 60 %: el portal tarda más en formarse
      await page.screenshot({ path: `${OUT}/anon_portada-viva-portal-${vpName}.png` });
      await page.waitForFunction(() => document.querySelector("section[data-live] video")?.ended, null, { timeout: 30000 }).catch(() => problems.push(`[portada viva/${vpName}] el vídeo no llegó al final`));
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/anon_portada-viva-diosa-${vpName}.png` });
      console.log("ok", `anon_portada-viva-{portal,diosa}-${vpName}.png`);
    }
    await ctx.close();
  }
}

await browser.close();
if (problems.length) {
  console.error("\nPROBLEMAS:\n" + problems.join("\n"));
  process.exit(1);
}
console.log("\nSin errores de consola, HTTP ni desbordes.");
