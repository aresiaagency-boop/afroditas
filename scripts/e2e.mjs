// Prueba de extremo a extremo sobre el modo simulación (datos ficticios).
// Uso: BASE_URL=http://localhost:3100 node scripts/e2e.mjs   — requiere un servidor recién arrancado.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
// Sufijo por ejecución: las comprobaciones no se confunden con datos de ejecuciones anteriores.
const RUN = Date.now().toString(36);
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

const browser = await chromium.launch();
async function session(role) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await ctx.addCookies([{ name: "afr_adult", value: "1", url: BASE }]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => check(`[${role}] sin errores de página`, false, e.message));
  if (role) {
    await page.goto(`${BASE}/entrar`);
    await page.locator(`form:has(input[value="${role}"]) button`).click();
    await page.waitForURL(/\/(feed|studio|admin)/);
  }
  return { ctx, page };
}

// ── Anónimo: puertas ─────────────────────────────────────────
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(BASE);
  check("puerta de mayoría de edad visible sin cookie", await page.getByRole("heading", { name: "Solo para adultos" }).isVisible());
  await page.getByRole("button", { name: "Tengo 18 años o más" }).click();
  await page.getByRole("heading", { name: "Solo para adultos" }).waitFor({ state: "hidden" });
  check("la puerta se cierra al declarar mayoría de edad", true);
  const feed = await page.goto(`${BASE}/feed`);
  check("sin sesión, /feed redirige a /entrar", feed.url().endsWith("/entrar"));
  const api = await ctx.request.get(`${BASE}/api/feed`);
  check("API de feed exige sesión (401)", api.status() === 401, `HTTP ${api.status()}`);
  const hook = await ctx.request.post(`${BASE}/api/events/n8n`, { data: { id: "x" } });
  check("webhook n8n rechaza peticiones sin firma", [401, 503].includes(hook.status()), `HTTP ${hook.status()}`);
  const headers = (await ctx.request.get(BASE)).headers();
  check("cabeceras de seguridad presentes", headers["x-frame-options"] === "DENY" && headers["x-content-type-options"] === "nosniff" && !!headers["rating"]);
  await ctx.close();
}

// ── Miembro ──────────────────────────────────────────────────
{
  const { ctx, page } = await session("member");
  const first = page.locator("article").first();
  const like = first.getByRole("button", { name: /me gusta/i });
  const before = Number(await like.locator(".data").innerText());
  const wasPressed = (await like.getAttribute("aria-pressed")) === "true";
  await like.click();
  await page.waitForFunction(([sel, b]) => Number(document.querySelector(sel)?.textContent) !== b, ["article .data", before]);
  const after = Number(await like.locator(".data").innerText());
  check("reaccionar cambia el contador en 1", after === before + (wasPressed ? -1 : 1), `${before} → ${after}`);

  await first.getByRole("button", { name: /comentarios/i }).click();
  await first.getByPlaceholder("Escribe un comentario").fill(`Qué elegancia. ${RUN}`);
  await first.getByRole("button", { name: "Comentar", exact: true }).click();
  await first.getByText(`Qué elegancia. ${RUN}`).waitFor();
  check("un comentario limpio se publica", true);

  await first.getByPlaceholder("Escribe un comentario").fill("tiene 16 años");
  await first.getByRole("button", { name: "Comentar", exact: true }).click();
  await page.getByText("AFRODITAS es solo para adultos").waitFor();
  check("el filtro bloquea una referencia a menores", true);

  const count = await page.locator("article").count();
  await page.getByRole("button", { name: "Cargar más" }).click();
  await page.waitForFunction((c) => document.querySelectorAll("article").length > c, count);
  check("«Cargar más» añade publicaciones por cursor", true, `${count} → ${await page.locator("article").count()}`);

  const studio = await page.goto(`${BASE}/studio`);
  check("un miembro no entra al Studio", studio.url().includes("/feed"));
  const live = await ctx.request.get(`${BASE}/api/studio/live`);
  check("API de Mission Control niega a un miembro (403)", live.status() === 403, `HTTP ${live.status()}`);
  const admin = await page.goto(`${BASE}/admin`);
  check("un miembro no entra a Administración", admin.url().includes("/feed"));
  const foreign = await page.goto(`${BASE}/mensajes/00000000-0000-4000-8000-000000004001`);
  check("conversación ajena devuelve 404", foreign.status() === 404, `HTTP ${foreign.status()}`);

  await page.goto(`${BASE}/perfil/isis.dorada`);
  await page.getByRole("button", { name: "Solicitar cita" }).click();
  await page.getByLabel("Mensaje para ella").fill("Hola Isis, me gustaría repetir el ritual la semana que viene.");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await page.getByText("Solicitud enviada").waitFor();
  check("solicitud de cita enviada a la profesional", true);

  await page.goto(`${BASE}/perfil/valeria.noir`);
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await page.waitForURL(/\/mensajes\//);
  await page.getByLabel(/Mensaje para/).fill(`Confirmo el viernes a las 21:00. ${RUN}`);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await page.getByText(`Confirmo el viernes a las 21:00. ${RUN}`).waitFor();
  check("mensaje directo enviado", true);
  await ctx.close();
}

// ── Profesional ──────────────────────────────────────────────
{
  const { ctx, page } = await session("professional");
  await page.getByRole("heading", { name: /Mission/ }).waitFor();
  await page.getByText(`Confirmo el viernes a las 21:00. ${RUN}`).first().waitFor({ timeout: 15000 });
  check("Mission Control muestra el mensaje nuevo del miembro", true);

  const reqCard = page.locator("li", { hasText: "Nico" }).filter({ has: page.getByRole("button", { name: "Aceptar y hablar" }) });
  await reqCard.getByRole("button", { name: "Aceptar y hablar" }).click();
  await page.getByText("Conversación abierta con Nico").waitFor();
  check("aceptar una solicitud abre la conversación", true);

  await page.getByRole("button", { name: "Añadir cita" }).click();
  await page.getByLabel("Título").fill(`Cena · prueba ${RUN}`);
  const start = new Date(Date.now() + 20 * 86400000);
  const local = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}T21:00`;
  await page.getByLabel("Empieza").fill(local);
  await page.getByLabel("Importe acordado (€)").fill("400");
  await page.getByRole("button", { name: "Guardar cita" }).click();
  await page.getByText(`Cena · prueba ${RUN}`).waitFor();
  check("cita añadida a la agenda", true);

  const monthBefore = (await (await ctx.request.get(`${BASE}/api/studio/live`)).json()).earnings.monthCents;
  await page.locator("li", { hasText: `Cena · prueba ${RUN}` }).getByRole("button", { name: "Completar" }).click();
  await page.getByText("Cita completada y sumada a tus ganancias").waitFor();
  const monthAfter = (await (await ctx.request.get(`${BASE}/api/studio/live`)).json()).earnings.monthCents;
  check("completar la cita suma su importe a Ganancias", monthAfter - monthBefore === 40000, `${monthBefore} → ${monthAfter}`);

  await page.goto(`${BASE}/studio/agentes`);
  await page.getByRole("radio", { name: /Hermes/ }).click();
  await page.getByLabel("Pídeselo a Hermes").fill("Borrador para responder a Leo, que pregunta por el martes");
  await page.getByRole("button", { name: "Enviar a Hermes" }).click();
  await page.getByText("Borrador (IA) — revisar antes de enviar:").first().waitFor();
  check("Hermes devuelve un borrador marcado como IA", true);

  await page.getByLabel("Pídeselo a Hermes").fill("anuncio para una chica de 16 años");
  await page.getByRole("button", { name: "Enviar a Hermes" }).click();
  await page.getByText("AFRODITAS es solo para adultos").waitFor();
  check("el agente rechaza una petición con menores", true);

  await page.goto(`${BASE}/studio/contenido`);
  await page.getByLabel("Describe la pieza").fill(`Portada ${RUN}: seda roja sobre mármol negro, luz de vela`);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Generar" }).click();
  await page.locator("li", { hasText: `Portada ${RUN}` }).first().getByText("Lista").waitFor({ timeout: 30000 });
  check("el trabajo de medios pasa de «Generando» a «Lista» por sondeo", true);

  await page.goto(`${BASE}/feed`);
  await page.getByLabel("Nueva publicación").fill(`Publicación de prueba ${RUN}: vuelvo el jueves.`);
  await page.getByRole("button", { name: "Publicar" }).click();
  await page.locator("article", { hasText: `Publicación de prueba ${RUN}` }).waitFor();
  check("la profesional publica y aparece en el feed", true);
  await ctx.close();
}

// ── Administración ───────────────────────────────────────────
{
  const { ctx, page } = await session("admin");
  await page.getByRole("heading", { name: "Moderación" }).waitFor();
  const open = await page.getByRole("button", { name: "Retirar" }).count();
  await page.getByRole("button", { name: "Desestimar" }).first().click();
  await page.getByText("Caso desestimado").waitFor();
  await page.waitForFunction((n) => document.querySelectorAll("button").length && [...document.querySelectorAll("button")].filter((b) => b.textContent?.trim() === "Retirar").length === n - 1, open);
  check("moderación cierra una denuncia", true);
  await page.getByText("report.dismissed").waitFor();
  check("la acción queda en la auditoría", true);
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} comprobaciones superadas`);
process.exit(failed.length ? 1 : 0);
