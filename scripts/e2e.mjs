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
  const gate = await page.getByRole("heading", { name: "Solo para adultos" }).waitFor({ timeout: 10000 }).then(() => true, () => false);
  check("puerta de mayoría de edad visible sin cookie", gate);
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

// ── Amado (rol member) ──────────────────────────────────────────────────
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
  check("un Amado no entra al Panel de control de Diosas", studio.url().includes("/feed"));
  const live = await ctx.request.get(`${BASE}/api/studio/live`);
  check("API del Panel de control de Diosas niega a un Amado (403)", live.status() === 403, `HTTP ${live.status()}`);
  const admin = await page.goto(`${BASE}/admin`);
  check("un Amado no entra a Administración", admin.url().includes("/feed"));
  const foreign = await page.goto(`${BASE}/mensajes/00000000-0000-4000-8000-000000004001`);
  check("conversación ajena devuelve 404", foreign.status() === 404, `HTTP ${foreign.status()}`);

  await page.goto(`${BASE}/perfil/isis.dorada`);
  await page.getByRole("button", { name: "Solicitar cita" }).click();
  await page.getByLabel("Mensaje para ella").fill("Hola Isis, me gustaría repetir el ritual la semana que viene.");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await page.getByText("Solicitud enviada").waitFor();
  check("solicitud de cita enviada a la Amante", true);

  await page.goto(`${BASE}/perfil/valeria.noir`);
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await page.waitForURL(/\/mensajes\//);
  await page.getByLabel(/Mensaje para/).fill(`Confirmo el viernes a las 21:00. ${RUN}`);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await page.getByText(`Confirmo el viernes a las 21:00. ${RUN}`).waitFor();
  check("mensaje directo enviado", true);

  // Las 33 experiencias: elegir, leer el relato, ver coincidencias y encender una llama.
  await page.goto(`${BASE}/afinidades`);
  const wish = page.locator('button[aria-label^="Deseo "]').first();
  const wished = await wish.getAttribute("aria-pressed");
  await wish.click();
  await page.waitForFunction((w) => document.querySelector('button[aria-label^="Deseo "]')?.getAttribute("aria-pressed") !== w, wished);
  check("el Amado marca y desmarca una de las 33 experiencias", true);
  await wish.click();
  await page.waitForFunction((w) => document.querySelector('button[aria-label^="Deseo "]')?.getAttribute("aria-pressed") === w, wished);
  await page.getByRole("button", { name: /Relato/ }).first().click();
  await page.getByText("Relato para ti").first().waitFor();
  check("el Amado recibe el relato y no la guía", (await page.getByText("Guía para ti").count()) === 0);
  check("se muestran las 33 experiencias a la vez", (await page.locator('button[aria-label^="Deseo "]').count()) === 33);

  await page.goto(`${BASE}/perfil/valeria.noir`);
  const sky = page.locator('[role="img"][aria-label$="coincidencias de 33"]').first();
  const beating = await sky.locator('.ld-gem[data-state="shared"]').count();
  const gems = await sky.locator(".ld-gem").count();
  check("en el perfil laten las coincidencias sobre las 33 experiencias", gems === 33 && beating > 0, `${beating} de ${gems} laten`);
  await page.getByRole("button", { name: "Encender llama" }).click();
  await page.getByRole("button", { name: /Llama encendida/ }).waitFor();
  check("el Amado enciende una llama", true);
  await ctx.close();
}

// ── Amante (rol professional) ──────────────────────────────────────────────
{
  const { ctx, page } = await session("professional");
  await page.getByRole("heading", { name: /Panel de control de Diosas/ }).waitFor();
  await page.getByText(`Confirmo el viernes a las 21:00. ${RUN}`).first().waitFor({ timeout: 15000 });
  check("el Panel de control de Diosas muestra el mensaje nuevo del Amado", true);
  check("el Panel de control de Diosas arranca plegado: solo Mensajes abierto", (await page.locator("details.ld-fold[open]").count()) === 1);

  await page.locator("summary", { hasText: "Solicitudes de contacto" }).click();

  const reqCard = page.locator("li", { hasText: "Nico" }).filter({ has: page.getByRole("button", { name: "Aceptar y hablar" }) });
  await reqCard.getByRole("button", { name: "Aceptar y hablar" }).click();
  await page.getByText("Conversación abierta con Nico").waitFor();
  check("aceptar una solicitud abre la conversación", true);

  await page.locator("summary", { hasText: "Agenda" }).click();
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
  check("la Amante publica y aparece en el feed", true);

  // Llamas: corresponder abre la conversación; Hermes propone chispas y no envía nada solo.
  await page.goto(`${BASE}/llamas`);
  await page.locator("li", { hasText: "Adrián" }).getByRole("button", { name: "Corresponder" }).click();
  await page.waitForURL(/\/mensajes\//);
  check("corresponder una llama hace match y abre la conversación", true);
  const sent = await page.locator("li.justify-end").count();
  await page.getByRole("button", { name: "Pedir una chispa a Hermes" }).click();
  const sparks = page.getByRole("group", { name: "Chispas sugeridas por Hermes" });
  await sparks.waitFor();
  await sparks.getByRole("button").first().click();
  const draft = await page.getByLabel(/Mensaje para/).inputValue();
  check("una chispa rellena el borrador y no se envía sola", draft.length > 20 && (await page.locator("li.justify-end").count()) === sent, `«${draft.slice(0, 50)}…»`);

  await page.goto(`${BASE}/afinidades`);
  await page.getByRole("button", { name: /Guía/ }).first().click();
  await page.getByText("Guía para ti").first().waitFor();
  check("la Amante recibe la guía y no el relato", (await page.getByText("Relato para ti").count()) === 0);

  // Reservado: ella da permiso a un match y él lo ve en su perfil.
  await page.goto(`${BASE}/studio/reservado`);
  const piece = page.locator("details.ld-fold", { hasText: "Ensayo de las siete prendas" });
  await piece.locator("summary").click();
  await piece.getByLabel("A quién").selectOption({ label: "Adrián" });
  await piece.getByRole("button", { name: "Dar permiso" }).click();
  await page.getByText("Permiso concedido").waitFor();
  check("la Amante da permiso sobre una pieza del reservado", true);
  await ctx.close();
}

// ── El Amado ve lo que le han abierto ────────────────────────
{
  const { ctx, page } = await session("member");
  await page.goto(`${BASE}/perfil/valeria.noir`);
  await page.locator("summary", { hasText: "Reservado para ti" }).click();
  await page.getByText("Ensayo de las siete prendas").waitFor();
  check("el Amado ve la pieza que ella le abrió", true);
  check("y no ve las que no le abrió", (await page.getByText("Sesión del espejo").count()) === 0);
  await page.goto(`${BASE}/llamas`);
  await page.locator("li", { hasText: "Valeria Noir" }).getByRole("link", { name: /Match/ }).first().waitFor();
  check("el match aparece en las llamas del Amado", true);
  await ctx.close();
}

// ── Cupido y El Portal Rojo: el Amado propone, la Amante dispone ─────
const AGREEMENT = "00000000-0000-4000-8000-000000007101"; // Adrián e Isis: firmado por ella, falta él
{
  const { ctx, page } = await session("member");
  await page.goto(`${BASE}/cupido`);
  await page.getByLabel("Tu idea").fill("Me gustaría que me atara con cuerdas y que mandara ella toda la tarde");
  await page.getByRole("radio", { name: /Atrevida/ }).check({ force: true });
  await page.getByRole("button", { name: "Pedir ideas a Cupido" }).click();
  await page.getByRole("heading", { name: "Cómo enfocarla" }).waitFor();
  check("Cupido propone una práctica que encaja con la idea", (await page.getByText("Cuerdas del Zigurat").count()) > 0);
  const notice = await page.locator("[data-cupid-agreement]").innerText();
  check("Cupido recuerda siempre el acuerdo firmado con huella SHA-256", /acuerdo/i.test(notice) && notice.includes("SHA-256"), notice.slice(0, 80));

  await page.goto(`${BASE}/portal-rojo`);
  await page.getByRole("heading", { name: "El Portal Rojo" }).waitFor();
  check("El Portal Rojo muestra las 33 Redside al Amado ULTRAVIP", (await page.locator("button.ld-xp-toggle").count()) === 33, String(await page.locator("button.ld-xp-toggle").count()));
  check("El Portal Rojo dice que no hay precios", (await page.getByText("no pone precio a ninguna práctica").count()) > 0);
  await page.locator("summary", { hasText: "Nueva propuesta" }).click();
  await page.locator("label", { hasText: "A sus Pies" }).locator('input[name="practice"]').check();
  await page.getByRole("button", { name: "Proponer" }).click();
  await page.getByText("Propuesta enviada").waitFor();
  check("el Amado propone a una Amante con match una práctica en la que coinciden", true);

  await page.goto(`${BASE}/portal-rojo/acuerdo/${AGREEMENT}`);
  await page.locator("[data-agreement-state]", { hasText: "Falta tu firma" }).waitFor();
  await page.getByLabel(/He leído el acuerdo entero/).check();
  await page.getByLabel(/Firmo porque quiero/).check();
  await page.getByRole("button", { name: "Firmo" }).click();
  await page.locator("[data-agreement-state]", { hasText: "Firmado por los dos" }).waitFor();
  check("el acuerdo vale cuando firman los dos", true);
  check("la huella del acuerdo se comprueba en pantalla", (await page.locator("[data-agreement-check]").innerText()).includes("Comprobado"));
  check("la huella SHA-256 tiene 64 caracteres", /^[0-9a-f]{64}$/.test((await page.locator("[data-agreement-hash]").innerText()).trim()));
  await ctx.close();
}
{
  const { ctx, page } = await session("professional");
  const res = await page.goto(`${BASE}/portal-rojo/acuerdo/${AGREEMENT}`);
  check("quien no es parte de un acuerdo no puede leerlo", res?.status() === 404, `HTTP ${res?.status()}`);
  await page.goto(`${BASE}/portal-rojo`);
  const proposal = page.locator('li[data-proposal="pending"]', { hasText: "Leo" });
  await proposal.waitFor();
  await proposal.locator("label", { hasText: "Sala de Espejos" }).locator('input[name="practice"]').check();
  await proposal.getByLabel("Palabra de seguridad").fill("rubí");
  await proposal.getByRole("button", { name: "Aceptar lo marcado" }).click();
  await page.waitForURL(/\/portal-rojo\/acuerdo\//);
  await page.locator("[data-agreement-state]", { hasText: "Falta tu firma" }).waitFor();
  const doc = await page.locator("[data-agreement-document]").innerText();
  check("la Amante acepta solo una parte y el acuerdo recoge eso y su palabra de seguridad", doc.includes("Sala de Espejos") && !doc.includes("Amo por una Noche") && doc.includes("«rubí»"));
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Retirar mi acuerdo" }).click();
  await page.locator("[data-agreement-state]", { hasText: "Retirado" }).waitFor();
  check("cualquiera de las dos partes retira el acuerdo cuando quiere", true);
  await ctx.close();
}
{
  const { ctx, page } = await session("admin");
  await page.goto(`${BASE}/portal-rojo`);
  check("administración no entra en El Portal Rojo", !page.url().includes("/portal-rojo"), page.url());
  await ctx.close();
}

// ── Móvil: nada montado sobre nada (el detalle completo lo mide `npm run audit:layout`) ──
{
  const { ctx, page } = await session("member");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`${BASE}/feed`, { waitUntil: "networkidle" });
  const head = await page.evaluate(() => {
    const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    const mark = box("header .ld-wordmark");
    const bell = box('header a[href="/notificaciones"]');
    return { gap: bell && mark ? bell.left - mark.right : -1, over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  check("móvil 320 px: la marca y la campana no se montan y nada desborda", head.gap >= 8 && head.over <= 1, `separación ${Math.round(head.gap)} px, desborde ${head.over} px`);

  await page.setViewportSize({ width: 390, height: 844 });
  const flag = page.getByRole("button", { name: "Denunciar publicación" }).nth(2);
  await flag.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await flag.click();
  await page.locator("dialog[open]").waitFor();
  const dlg = await page.evaluate(() => {
    const r = document.querySelector("dialog[open]").getBoundingClientRect();
    return { y: window.scrollY, inside: r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth };
  });
  check("móvil: un diálogo se abre dentro de la pantalla y la página no salta arriba", dlg.inside && before > 200 && Math.abs(dlg.y - before) < 4, `scroll ${Math.round(before)} → ${Math.round(dlg.y)}`);
  await page.keyboard.press("Escape");

  // Teclado abierto: la pantalla se queda en 480 px de alto y «Enviar» sigue por encima de la barra inferior.
  await page.setViewportSize({ width: 390, height: 480 });
  await page.goto(`${BASE}/mensajes`);
  await page.locator('main a[href^="/mensajes/"]').first().click();
  await page.locator("#chat-input").waitFor();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const chat = await page.evaluate(() => {
    const send = [...document.querySelectorAll("form button")].find((b) => b.textContent?.trim() === "Enviar")?.getBoundingClientRect();
    const dock = document.querySelector(".ld-dock")?.getBoundingClientRect();
    const field = document.querySelector("#chat-input")?.getBoundingClientRect();
    return send && dock && field ? { clear: dock.top - send.bottom, fieldTop: field.top, header: document.querySelector("header").getBoundingClientRect().bottom } : null;
  });
  check("móvil con teclado: el campo y «Enviar» quedan entre la cabecera y la barra inferior", !!chat && chat.clear >= 8 && chat.fieldTop >= chat.header, chat ? `${Math.round(chat.clear)} px sobre la barra` : "no encontrado");
  await ctx.close();
}

// ── Membresías: paquetes, precios y activación por la casa ───
{
  const { ctx, page } = await session("member");
  await page.goto(`${BASE}/membresias`);
  await page.getByRole("heading", { name: "Elige tu paquete" }).waitFor();
  const cards = await page.locator("li[data-plan]").evaluateAll((els) => els.map((el) => `${el.dataset.plan}:${el.querySelector(".data")?.textContent?.trim()}`));
  check("Membresías muestra los cuatro paquetes del Amado con sus precios", cards.join(" | ") === "oro:99 € | ultra:249 € | macho-alfa:590 € | portal-rojo:1.490 €", cards.join(" | "));
  const totals = await page.locator("[data-plan-total] .data").allInnerTexts();
  check("cada precio es más IVA y enseña el total con el impuesto", (await page.getByText("+ IVA al mes").count()) === 4 && totals.join(" | ") === "119,79 € | 301,29 € | 713,90 € | 1.802,90 €", totals.join(" | "));
  check("el paquete del Amado de demostración es El Portal Rojo", (await page.locator("[data-membership-status]").innerText()).includes("El Portal Rojo"));
  await ctx.close();
}
{
  const { ctx, page } = await session("admin");
  const request = page.locator("li", { hasText: "@nico.v" }).filter({ hasText: "Oro" });
  await request.getByRole("button", { name: "Activar 30 días" }).click();
  await page.getByText("Paquete activo durante 30 días").waitFor();
  check("administración activa el paquete que pidió un Amado", true);
  await ctx.close();
}

// ── Comisiones: recomendación, comprobación y pago ───────────
{
  const { ctx, page } = await session("professional");
  await page.goto(`${BASE}/studio/comisiones`);
  await page.getByRole("heading", { name: "Tus comisiones" }).waitFor();
  const due = page.locator('li[data-commission="payable"]');
  check("la Amante ve su comisión del 10 % lista para pagar, con la huella comprobada", (await due.count()) === 1 && (await due.innerText()).includes("149 €") && (await due.innerText()).includes("Huella comprobada"), (await due.allInnerTexts()).join(" ").slice(0, 90));
  check("y la recomendación que aún espera la confirmación del Amado", (await page.locator('li[data-referral="proposed"]', { hasText: "Bruno" }).count()) === 1);
  await ctx.close();
}
{
  const { ctx, page } = await session("admin");
  const row = page.locator('li[data-commission="payable"]', { hasText: "Valeria Noir" });
  page.once("dialog", (d) => d.accept("TRANSFERENCIA-DEMO-001"));
  await row.getByRole("button", { name: "Marcar pagada" }).click();
  await page.getByText("Comisión pagada").first().waitFor();
  check("administración paga una comisión comprobada y apunta la referencia", true);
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
