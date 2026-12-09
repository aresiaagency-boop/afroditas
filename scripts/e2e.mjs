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

// Cámara de mentira para probar La Cámara del palacio sin hardware: el navegador entrega una imagen de prueba.
const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
async function session(role) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await ctx.addCookies([{ name: "afr_adult", value: "1", url: BASE }]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => check(`[${role}] sin errores de página`, false, e.message));
  if (role) {
    await page.goto(`${BASE}/entrar`);
    await page.locator(`form:has(input[value="${role}"]) button`).click();
    await page.waitForURL(/\/(feed|studio|admin|templo)/);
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

  // El palacio tiene su propia puerta: la sesión de fuera no basta.
  await page.goto(`${BASE}/portal-rojo`);
  check("sin pase, El Portal Rojo lleva a la puerta del palacio", page.url().endsWith("/portal-rojo/entrada"), page.url());
  check("la puerta está abierta para quien tiene el paquete y enseña la llave", (await page.locator('[data-gate="open"] [data-gate-key]').count()) === 1);
  await page.locator("[data-gate-key]").click();
  await page.waitForURL(/\/portal-rojo(\?llegada=1)?$/);
  await page.locator("[data-arrival]").waitFor({ state: "detached", timeout: 8000 });
  check("al cruzar la puerta, la llegada se ve una vez y deja paso al palacio", !page.url().includes("llegada"), page.url());
  await page.getByRole("heading", { name: "El Portal Rojo" }).waitFor();
  check("el palacio tiene sus seis salas y un chambelán que dice por dónde seguir", (await page.locator("[data-sala]").count()) === 6 && (await page.locator("[data-chamberlain]").count()) === 1);
  check("la cámara solo se permite dentro del palacio", ((await page.request.get(`${BASE}/portal-rojo`)).headers()["permissions-policy"] ?? "").includes("camera=(self)") && ((await page.request.get(`${BASE}/feed`)).headers()["permissions-policy"] ?? "").includes("camera=()"));
  check("El Portal Rojo muestra las 33 Redside al Amado ULTRAVIP", (await page.locator("button.ld-xp-toggle").count()) === 33, String(await page.locator("button.ld-xp-toggle").count()));
  check("El Portal Rojo dice que no hay precios", (await page.getByText("no pone precio a ninguna práctica").count()) > 0);
  const openSala = (id) => page.evaluate((sala) => void (document.querySelector(`[data-sala="${sala}"] > details`).open = true), id);
  await openSala("galeria");
  await page.locator('[data-sala="galeria"] .ld-fold-body summary', { hasText: "Venus" }).click();
  await page.locator('[data-sala="galeria"] li', { hasText: "Amo por una Noche" }).getByRole("button", { name: "Detalle" }).click();
  const scene = await page.locator('[data-scene="amo-por-una-noche"]').innerText();
  check("cada práctica trae su guion de rol: personaje y primera frase", /la señora de la casa/i.test(scene) && scene.includes("las llaves las tengo yo"), scene.slice(0, 70));
  await openSala("boveda");
  check("el Amado ve en La Bóveda Roja solo lo que ella le abrió, con fecha de cierre", (await page.locator("[data-vault-open] li").count()) === 1 && (await page.locator("[data-vault-open]").innerText()).includes("Hielo y fuego") && (await page.locator("[data-vault-open]").innerText()).includes("Se cierra el"));
  await openSala("camara");
  check("sin permiso de cámara, el Amado no tiene botón de grabar", (await page.getByRole("button", { name: "Abrir la cámara" }).count()) === 0);
  await page.locator('[data-sala="camara"] .ld-fold-body summary', { hasText: "Pedir la cámara" }).click();
  await page.getByLabel(/Acepto aparecer/).check();
  await page.getByRole("button", { name: "Pedir la cámara" }).click();
  await page.locator('[data-permit="pending"]', { hasText: "Isis" }).waitFor();
  check("el Amado pide la cámara aceptando aparecer, y queda a la espera de ella", true);
  await openSala("pactos");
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
  await ctx.grantPermissions(["camera", "microphone"], { origin: BASE });
  await page.goto(`${BASE}/portal-rojo/entrada`);
  await page.locator("[data-gate-key]").click();
  await page.waitForURL(/\/portal-rojo(\?llegada=1)?$/);
  await page.locator("[data-arrival]").waitFor({ state: "detached", timeout: 8000 });
  const res = await page.goto(`${BASE}/portal-rojo/acuerdo/${AGREEMENT}`);
  check("quien no es parte de un acuerdo no puede leerlo", res?.status() === 404, `HTTP ${res?.status()}`);
  await page.goto(`${BASE}/portal-rojo`);
  const openSala = (id) => page.evaluate((sala) => void (document.querySelector(`[data-sala="${sala}"] > details`).open = true), id);

  // La Bóveda Roja: convenio firmado, sus piezas y a quién se las abre.
  await openSala("boveda");
  await page.locator('[data-sala="boveda"] .ld-fold-body summary', { hasText: "Tu convenio con la casa" }).click();
  check("el convenio de la Amante está firmado y su huella se comprueba en pantalla", (await page.locator('[data-convention="signed"]').innerText()).includes("Comprobado"));
  await page.locator('[data-sala="boveda"] .ld-fold-body summary', { hasText: "Tus piezas" }).click();
  const closed = page.locator('li[data-piece="active"]', { hasText: "Ensayo ante el espejo" });
  await closed.getByLabel("Abrir a").selectOption("leo.park");
  await closed.getByRole("button", { name: "Abrir", exact: true }).click();
  await closed.getByText(/La ve Leo hasta el/).waitFor();
  check("la Amante abre una pieza a un Amado por unos días", true);
  check("la Amante puede retirar cada una de sus piezas", (await page.locator('li[data-piece] button', { hasText: "Retirar la pieza" }).count()) === (await page.locator("li[data-piece]").count()));

  // La Cámara: él la pidió; ella la concede y graba.
  await openSala("camara");
  const asked = page.locator('[data-permit="pending"]', { hasText: "Leo" });
  await asked.getByRole("button", { name: "Conceder" }).click();
  await page.locator('[data-permit="granted"]', { hasText: "Leo" }).waitFor();
  check("la cámara se enciende solo cuando la Amante la concede", true);
  await page.locator('[data-sala="camara"] .ld-fold-body summary').filter({ has: page.getByText("Grabar", { exact: true }) }).click();
  await page.getByRole("button", { name: "Abrir la cámara" }).click();
  await page.getByRole("button", { name: "Grabar", exact: true }).click();
  await page.locator('[data-red-camera="recording"]').waitFor();
  await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Parar" }).click();
  await page.locator('[data-red-camera="review"]').waitFor();
  await page.getByLabel("Título de la pieza").fill("Prueba de cámara");
  await page.getByRole("button", { name: "Guardar en La Bóveda Roja" }).click();
  await page.getByText("Pieza guardada en La Bóveda Roja").waitFor();
  await page.locator('li[data-piece="active"]', { hasText: "Prueba de cámara" }).waitFor({ state: "attached" });
  check("la cámara del palacio graba y la pieza entra en La Bóveda Roja de la Amante", true);

  await openSala("pactos");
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
  await page.goto(`${BASE}/admin`);
  check("dirección gestiona La Bóveda Roja: ve las piezas y puede ocultarlas o borrarlas", (await page.locator("[data-red-media]").count()) >= 3 && (await page.locator('[data-red-media="active"] button', { hasText: "Ocultar" }).count()) >= 1);
  await ctx.close();
}
{
  // Un Amado sin el paquete: la puerta existe, pero cerrada, y pedir el pase no se lo da.
  const { ctx, page } = await session("member-oro");
  await page.goto(`${BASE}/portal-rojo/entrada`);
  check("sin el paquete El Portal Rojo la puerta del palacio está cerrada", (await page.locator('[data-gate="closed"]').count()) === 1 && (await page.locator("[data-gate-key]").count()) === 0);
  await ctx.request.post(`${BASE}/api/auth/portal`, { headers: { origin: BASE } });
  await page.goto(`${BASE}/portal-rojo`);
  check("pedir el pase sin el paquete no abre el palacio", page.url().endsWith("/portal-rojo/entrada"), page.url());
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
  check("Membresías muestra los cuatro paquetes del Amado con sus precios", cards.join(" | ") === "portal-rojo:1.490 € | macho-alfa:590 € | ultra:249 € | oro:99 €", cards.join(" | "));
  const totals = await page.locator("[data-plan-total] .data").allInnerTexts();
  check("cada precio es más IVA y enseña el total con el impuesto", (await page.getByText("+ IVA al mes").count()) === 4 && totals.join(" | ") === "1.802,90 € | 713,90 € | 301,29 € | 119,79 €", totals.join(" | "));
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

// ── Templos de Placer: red, pasaporte, presencia, conformidad, ayuda y Dirección ──
const TEMPLE = { madrid: "templo-de-venus-madrid", barcelona: "casa-hathor-barcelona", valencia: "jardin-de-ishtar-valencia" };
const madridDay = (offset) => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
};
/** Lo que el servidor pone en el formulario «Estoy en…» para que funcione sin JavaScript: con eso se puede repetir el envío a mano. */
let presenceReplay = null;
{
  // Amado con Oro (Mateo): la red está cerrada.
  const { ctx, page } = await session("member-oro");
  await page.goto(`${BASE}/templos`);
  await page.locator('[data-temples="closed"]').waitFor();
  const text = await page.locator("main").innerText();
  check("un Amado con Oro no ve la red de Templos: ni un Templo, ni quién está, ni eventos", !/Templo de Venus|Casa Hathor|Jardín de Ishtar|Valeria|Noche de jazz/.test(text) && (await page.locator("[data-temple], [data-presence]").count()) === 0);
  check("la puerta cerrada explica qué es y lleva a Membresías", text.includes("Se abre con el paquete Ultra o superior") && (await page.locator('main a[href="/membresias"]').count()) > 0);
  await page.goto(`${BASE}/templos/${TEMPLE.madrid}`);
  await page.waitForURL(/\/templos$/, { timeout: 10000 }).catch(() => {});
  check("con Oro tampoco se entra a la ficha de un Templo por su dirección", page.url().endsWith("/templos") && (await page.locator('[data-temples="closed"]').count()) === 1, page.url());
  await ctx.close();
}
{
  const { ctx, page } = await session("member");
  await page.goto(`${BASE}/templos`);
  await page.locator('[data-temples="open"]').waitFor();
  const scores = (await page.locator("section[data-city] > div > details > summary .ld-fold-value").allInnerTexts()).map(Number);
  check("el Amado con paquete alto ve los cuatro Templos afiliados, ordenados por puntuación", scores.length === 4 && scores.every((n, i) => i === 0 || scores[i - 1] >= n) && (await page.getByText("Villa Lupercal").count()) === 0, scores.join(" ≥ "));
  check("ve los eventos de su rango, también la velada de El Portal Rojo", (await page.locator(`[data-temple="${TEMPLE.madrid}"] [data-event-rank]`).count()) === 3);
  check("su pasaporte empieza con tres sellos", (await page.locator('[data-passport-value="Sellos"]').textContent()).trim() === "3");
  check("las cortesías de su paquete son de hostelería", (await page.locator("[data-perks] li").allTextContents()).join(" | ") === "Copa de bienvenida | Guardarropa | Zona reservada, donde la haya | Spa de la casa, donde lo haya | Conserjería de la casa");

  await page.goto(`${BASE}/templos/${TEMPLE.barcelona}`);
  await page.locator("summary", { hasText: "Sellar mi pasaporte" }).click();
  await page.getByLabel("Código de recepción").fill("NO-ES-ESTE");
  await page.getByRole("button", { name: "Sellar mi pasaporte" }).click();
  await page.getByText("Ese código no es el de la recepción").waitFor();
  check("un código de recepción equivocado no sella", true);
  await page.getByLabel("Código de recepción").fill("hathor2026");
  await page.getByRole("button", { name: "Sellar mi pasaporte" }).click();
  await page.locator("[data-stamped-today]").waitFor();
  check("con el código de la recepción el Amado sella su pasaporte, una vez al día", true);
  await page.locator("summary", { hasText: "Higiene, discreción y trato" }).click();
  await page.locator(`[data-review-form="${TEMPLE.barcelona}"]`).getByLabel("Trato").selectOption("4");
  await page.getByRole("button", { name: "Guardar mi reseña" }).click();
  await page.getByText("Reseña guardada").waitFor();
  check("con un sello puede reseñar higiene, discreción y trato", true);
  check("la huella del código de afiliación tiene 64 caracteres y está comprobada", /^[0-9a-f]{64}$/.test((await page.locator("[data-affiliation-hash]").textContent()).trim()) && (await page.locator("[data-affiliation-check]").textContent()).includes("Huella comprobada"));
  await page.goto(`${BASE}/templos`);
  check("el pasaporte sube de nivel con un Templo distinto", (await page.locator('[data-passport-value="Sellos"]').textContent()).trim() === "4" && (await page.locator('[data-passport-value="Nivel"]').textContent()).trim() === "Conocedor");

  // Conformidad: en el chat, dentro de «Memoria de encuentros», cada parte confirma una vez.
  await page.goto(`${BASE}/mensajes/00000000-0000-4000-8000-000000004050`);
  await page.locator("summary", { hasText: "Memoria de encuentros" }).click();
  const pending = page.locator('[data-conformity="pending"]');
  await pending.waitFor();
  for (const group of await pending.locator("fieldset").all()) await group.getByLabel("Sí").check();
  await pending.getByRole("button", { name: "Confirmar el encuentro" }).click();
  await page.getByText("Conformidad guardada").waitFor();
  await page.locator('[data-conformity="given"]').waitFor();
  check("el Amado confirma su encuentro una vez y ya no puede cambiarlo", (await page.locator('[data-conformity="pending"]').count()) === 0);
  const studio = await page.goto(`${BASE}/studio/templos`);
  check("un Amado no llega al formulario «Estoy en…»", studio.url().includes("/feed"), studio.url());
  await ctx.close();
}
{
  const { ctx, page } = await session("professional");
  await page.goto(`${BASE}/studio/templos`);
  await page.getByRole("heading", { name: "Templos", exact: true }).waitFor();
  const form = page.locator("form:has(#pf-temple)");
  const named = await form.evaluate((f) => [...f.elements].map((el) => el.getAttribute("name")).filter((n) => n && !n.startsWith("$")));
  check("«Estoy en…» solo pide Templo y fechas: no hay campo para anunciar a otra persona", named.join(",") === "temple,startsOn,endsOn", named.join(","));
  await form.getByLabel("En qué Templo").selectOption(TEMPLE.valencia);
  await form.getByLabel("Desde").fill(madridDay(20));
  await form.getByLabel("Hasta").fill(madridDay(25));
  await form.getByRole("button", { name: "Anunciar que estoy" }).click();
  await page.locator(`[data-my-presence="${TEMPLE.valencia}"]`).waitFor();
  check("la Amante anuncia «Estoy en…» con fechas", true);
  await form.getByLabel("En qué Templo").selectOption(TEMPLE.barcelona);
  await form.getByLabel("Desde").fill(madridDay(22));
  await form.getByLabel("Hasta").fill(madridDay(23));
  await form.getByRole("button", { name: "Anunciar que estoy" }).click();
  await page.getByText("Ya has anunciado que estás en otro sitio esos días").waitFor();
  check("no puede anunciar que está en dos sitios los mismos días", true);
  await form.getByLabel("Desde").fill(madridDay(1));
  await form.getByLabel("Hasta").fill(madridDay(90));
  await form.getByRole("button", { name: "Anunciar que estoy" }).click();
  await page.getByText("Una presencia dura como mucho 60 días").waitFor();
  check("una presencia no pasa de 60 días", true);

  await page.goto(`${BASE}/templos/${TEMPLE.valencia}`);
  check("su presencia sale en la ficha del Templo", (await page.locator('[data-presence="valeria.noir"]').count()) === 1);
  check("la Amante no tiene dónde sellar: el pasaporte es del Amado", (await page.getByText("Sellar mi pasaporte").count()) === 0);

  // El mismo envío, repetido a mano con la sesión de otra cuenta, no crea nada (ver más abajo).
  const html = await (await ctx.request.get(`${BASE}/studio/templos`)).text();
  const at = html.indexOf('id="pf-temple"');
  const formHtml = html.slice(html.lastIndexOf("<form", at), at);
  presenceReplay = [...formHtml.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?/g)].map((m) => [m[1], (m[2] ?? "").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&")]);

  await page.goto(`${BASE}/studio/templos`);
  await page.locator(`[data-my-presence="${TEMPLE.valencia}"]`).getByRole("button", { name: /Quitar mi presencia/ }).click();
  await page.locator(`[data-my-presence="${TEMPLE.valencia}"]`).waitFor({ state: "detached" });
  check("y la quita ella cuando quiere", true);

  // Ayuda confidencial: llega a moderación y en su pantalla no queda rastro.
  await page.locator("summary", { hasText: "Ayuda confidencial" }).click();
  const police = await page.locator("[data-police-line]").innerText();
  check("el botón de ayuda enseña el canal de la Policía contra la trata", police.includes("900 10 50 90") && police.includes("trata@policia.es"), police.slice(0, 70));
  const plea = `Me tienen retenida y me han quitado el pasaporte. ${RUN}`;
  await page.getByLabel("Qué pasa").fill(plea);
  await page.getByRole("button", { name: "Pedir ayuda a moderación" }).click();
  await page.locator("[data-help-sent]").waitFor();
  check("una petición de ayuda con palabras que el filtro corta se envía igual", true);
  await page.reload();
  check("en la pantalla de la Amante no queda copia de lo que escribió", !(await page.content()).includes(RUN) && (await page.locator("[data-help-sent]").count()) === 0);
  await page.goto(`${BASE}/notificaciones`);
  check("ni un aviso que la delate", !/ayuda/i.test(await page.locator("main").innerText()));

  await page.goto(`${BASE}/llamas`);
  const trust = await page.locator("li.ld-xp [data-trust]").evaluateAll((els) => els.map((el) => Number(el.dataset.trust)));
  check("la Amante ve la puntuación de confianza de quien le encendió una llama", trust.length >= 3 && trust.every((n) => n >= 0 && n <= 100), trust.join(", "));
  await ctx.close();
}
// Nadie crea una presencia para otra persona: el envío de «Estoy en…» repetido con otra sesión no hace nada.
for (const role of ["member", "admin", "professional"]) {
  const { ctx, page } = await session(role);
  const multipart = Object.fromEntries([...presenceReplay, ["temple", TEMPLE.valencia], ["startsOn", madridDay(30)], ["endsOn", madridDay(33)]]);
  const res = await ctx.request.post(`${BASE}/studio/templos`, { multipart, headers: { origin: BASE }, maxRedirects: 0 }).catch((e) => ({ status: () => `sin respuesta: ${e.message.slice(0, 60)}` }));
  await page.goto(`${BASE}/templos/${TEMPLE.valencia}`);
  const present = await page.locator("[data-presence]").evaluateAll((els) => els.map((el) => el.dataset.presence));
  if (role === "professional") {
    // Control: con la sesión de la propia Amante, ese mismo envío sí anuncia SU presencia. Así se sabe que la repetición es válida.
    check("control: el envío repetido con la sesión de la propia Amante crea su presencia", present.includes("valeria.noir"), `HTTP ${res.status()} · ${present.join(", ")}`);
  } else {
    check(`${role === "member" ? "un Amado" : "administración"} no puede crear una presencia, ni para sí ni para otra persona`, present.join(",") === "ishtar.rouge", `HTTP ${res.status()} · ${present.join(", ")}`);
  }
  await ctx.close();
}
{
  const { ctx, page } = await session("admin");
  await page.goto(`${BASE}/admin/templos`);
  await page.getByRole("heading", { name: "Templos", exact: true }).waitFor();
  const plea = page.locator('li[data-help="open"]', { hasText: RUN });
  await plea.waitFor();
  check("la petición llega a moderación, marcada como urgente", (await plea.getByText("Urgente").count()) === 1 && (await plea.innerText()).includes("valeria.noir"));
  await plea.getByRole("button", { name: "Atendida" }).click();
  await page.getByText("Petición atendida").waitFor();
  check("moderación atiende la petición de ayuda", true);
  check("en la gestión de Templos no hay forma de anunciar ni mover la presencia de una Amante", (await page.locator('input[name="startsOn"], input[name="endsOn"], select[name="temple"]').count()) === 0);

  const pendingTemple = page.locator("details.ld-fold", { hasText: "Villa Lupercal" });
  await pendingTemple.locator("summary").click();
  await pendingTemple.getByLabel(/El responsable ha leído el código/).check();
  await pendingTemple.getByLabel(/He comprobado, fuera de esta pantalla/).check();
  await pendingTemple.getByRole("button", { name: "Afiliar", exact: true }).click();
  await page.locator('[data-admin-temple="villa-lupercal-sevilla"][data-status="affiliated"]').waitFor();
  check("Dirección afilia un Templo pendiente y queda la huella SHA-256 de su código", /^[0-9a-f]{64}$/.test((await page.locator('[data-admin-temple="villa-lupercal-sevilla"] [data-admin-hash]').textContent()).trim()));
  await page.goto(`${BASE}/templos`);
  check("un Templo recién afiliado entra en la red", (await page.getByText("Villa Lupercal").count()) > 0 && (await page.locator("section[data-city]").count()) === 5);

  await page.goto(`${BASE}/admin/direccion`);
  await page.getByRole("heading", { name: "Panel de dirección" }).waitFor();
  check("el panel de Dirección dibuja las cinco series semanales con su tabla alternativa", (await page.locator("figure[data-chart] svg[role='img']").count()) === 5 && (await page.locator("table.dv-table").count()) >= 1);
  await page.locator("summary", { hasText: "Palancas" }).click();
  const levers = await page.locator("[data-levers] li").allInnerTexts();
  check("las palancas son frases completas sobre la plataforma", levers.some((l) => l.includes("En Bilbao hay un Templo sin horario publicado.")) && levers.every((l) => !/encuentro|servicio/i.test(l)), `${levers.length} palancas`);
  const panel = await page.locator("main").evaluate((el) => {
    for (const d of el.querySelectorAll("details")) d.open = true;
    return el.innerText;
  });
  check("en el panel de Dirección no sale ninguna persona", !/@[a-z]|valeria|isis|adri[aá]n|\bleo\b|dar[ií]o|cleo/i.test(panel));
  const svg = page.locator('figure[data-chart="messages"] svg');
  await svg.focus();
  await page.keyboard.press("ArrowLeft");
  check("una gráfica se recorre con el teclado y dice la cifra de cada semana", /mensajes · semana del/.test(await page.locator('figure[data-chart="messages"] .dv-tip').innerText()));
  await ctx.close();
}

// ── Tus Finanzas y planes de placer: ella ofrece, él pide, la casa cobra a mano y se queda el 20 % ──
{
  const { ctx, page } = await session("professional");
  await page.goto(`${BASE}/studio/finanzas`);
  // El Panel tiene esqueleto de carga: la redirección a la puerta llega en la misma respuesta, un instante después.
  await page.waitForURL(/\/studio\/finanzas\/entrada$/, { timeout: 10000 }).catch(() => {});
  check("sin pase, Tus Finanzas lleva a su puerta", page.url().endsWith("/studio/finanzas/entrada") && (await page.locator("[data-finance-key]").count()) === 1 && (await page.locator("[data-finance]").count()) === 0, page.url());
  await page.locator("[data-finance-key]").click();
  await page.waitForURL(/\/studio\/finanzas$/);
  await page.locator("[data-finance]").waitFor();
  check("Tus Finanzas enseña en vivo lo ganado, lo pagable, lo que espera y lo cobrado", (await page.locator("[data-live-clock]").count()) === 1 && (await page.getByText("Lista para cobrar").count()) > 0 && (await page.getByText("En espera").count()) > 0);
  const fold = (title) => page.locator("details.ld-fold > summary").filter({ has: page.getByText(title, { exact: true }) });
  await fold("Mis planes").click();
  await fold("Publicar un plan nuevo").click();
  const publish = page.locator("form").filter({ has: page.getByLabel("Tipo de plan") });
  await publish.getByLabel("Tipo de plan").selectOption("audio-al-oido");
  await publish.getByLabel("Tu título").fill("Cita en un hotel");
  await publish.getByLabel("Precio en euros, sin IVA").fill("45");
  await publish.getByRole("button", { name: "Publicar el plan" }).click();
  await page.getByText(/solo contenido o un servicio a distancia/).waitFor();
  check("un plan que habla de verse en persona no se publica", (await page.locator('[data-plan]', { hasText: "Cita en un hotel" }).count()) === 0);
  await publish.getByLabel("Tu título").fill("Voz baja, para ti");
  await publish.getByRole("button", { name: "Publicar el plan" }).click();
  await page.locator('[data-plan="active"]', { hasText: "Voz baja, para ti" }).waitFor();
  check("la Amante publica un plan del catálogo con su precio: 45 € más IVA, 36 € para ella", (await page.locator('[data-plan="active"]', { hasText: "Voz baja, para ti" }).innerText()).replace(/\s+/g, " ").includes("para ti 36 €"));
  // «Pedidos» viene abierto mientras haya alguno en curso.
  const asked = page.locator('li[data-order="requested"]', { hasText: "Bruno" });
  await asked.getByRole("button", { name: "Aceptar" }).click();
  await page.locator('li[data-order="accepted"]', { hasText: "Bruno" }).waitFor();
  check("la Amante acepta un pedido; sin cobro confirmado no puede entregarlo", (await page.locator('li[data-order="accepted"]', { hasText: "Bruno" }).getByRole("button", { name: "Marcar entregado" }).count()) === 0);
  await fold("Gastos").click();
  await page.getByLabel("En qué").fill("Micrófono de corbata");
  await page.getByLabel("Importe en euros").fill("24,90");
  await page.getByRole("button", { name: "Apuntar gasto" }).click();
  await page.locator("[data-expense]", { hasText: "Micrófono de corbata" }).waitFor();
  check("la Amante apunta un gasto y lo ve en su lista", true);
  await fold("Guías: cómo hacer cada plan").click();
  check("hay una guía desplegable por cada tipo de plan", (await page.locator("[data-guide]").count()) === 8);
  await ctx.close();
}
{
  const { ctx, page } = await session("admin");
  await page.goto(`${BASE}/admin/finanzas`);
  await page.locator("[data-admin-finance]").waitFor();
  const dialog = (text) => page.once("dialog", (d) => d.accept(text));
  const order = page.locator('li[data-order="accepted"]', { hasText: "@bruno.s" });
  dialog("TRANSF-E2E-1");
  await order.getByRole("button", { name: "Confirmar cobro" }).click();
  await page.locator('li[data-order="paid"]', { hasText: "@bruno.s" }).waitFor();
  check("dirección confirma el cobro de un pedido aceptado con su referencia", true);
  const due = page.locator('li[data-settlement="payable"]').first();
  const before = await page.locator('li[data-settlement="paid"]').count();
  dialog("PAGO-E2E-1");
  await due.getByRole("button", { name: "Marcar pagada" }).click();
  await page.waitForFunction((n) => document.querySelectorAll('li[data-settlement="paid"]').length === n + 1, before);
  check("dirección paga una liquidación comprobada y con el plazo cumplido", true);
  const templeDue = page.locator('[data-temple-due="templo-de-venus-madrid"]');
  check("dirección ve la comisión de cada Templo y no puede pagarla antes del plazo", (await templeDue.count()) === 1 && /en espera/.test((await templeDue.textContent()) ?? "") && (await templeDue.locator("button").count()) === 0);
  check("dirección no tiene dónde publicar un plan en nombre de una Amante", (await page.getByRole("button", { name: /Publicar/ }).count()) === 0);
  await page.goto(`${BASE}/studio/finanzas`);
  await page.waitForURL((u) => !u.pathname.startsWith("/studio"), { timeout: 10000 }).catch(() => {});
  check("administración no entra en Tus Finanzas de nadie", !page.url().includes("/studio/finanzas") && (await page.locator("[data-finance]").count()) === 0, page.url());
  await ctx.close();
}
{
  const { ctx, page } = await session("professional");
  await ctx.request.post(`${BASE}/api/auth/finanzas`, { headers: { origin: BASE } });
  await page.goto(`${BASE}/studio/finanzas`);
  const paid = page.locator('li[data-order="paid"]', { hasText: "Bruno" });
  page.once("dialog", (d) => d.accept());
  await paid.getByRole("button", { name: "Marcar entregado" }).click();
  await page.locator('li[data-order="delivered"]', { hasText: "Bruno" }).waitFor();
  check("con el cobro confirmado, la Amante entrega", true);
  await ctx.close();
}
{
  const { ctx, page } = await session("member");
  await page.goto(`${BASE}/planes`);
  await page.locator("[data-plans]").waitFor();
  check("el Amado ve los planes de la Amante con la que tiene match, con precio más IVA", (await page.locator("[data-offer]").count()) >= 1 && (await page.getByText("+ IVA").count()) >= 1);
  check("los planes dicen que no son una cita", (await page.getByText("nunca es una cita").count()) === 1);
  // Para entonces Adrián tiene match con dos Amantes: los planes de cada una van en su pliegue.
  const isisFold = page.locator("details.ld-fold", { has: page.locator("summary", { hasText: "Isis Dorada" }) });
  if (!(await isisFold.evaluate((d) => d.open))) await isisFold.locator("summary").click();
  const offer = page.locator('[data-offer="guion-de-fantasia"]');
  await offer.getByLabel(/Qué te gustaría/).fill("Nos vemos en tu casa");
  await offer.getByRole("button", { name: /Pedir/ }).click();
  await offer.getByText(/solo contenido o un servicio a distancia/).waitFor();
  check("una nota que pide verse en persona no se envía", true);
  await offer.getByLabel(/Qué te gustaría/).fill("Con velas y sin prisa");
  await offer.getByRole("button", { name: /Pedir/ }).click();
  await page.getByText("Pedido enviado").waitFor();
  await page.locator('li[data-order="requested"]', { hasText: "Tu ritual, escrito" }).waitFor({ state: "attached" });
  check("el Amado pide un plan y queda a la espera de ella", true);
  await ctx.request.post(`${BASE}/api/auth/finanzas`, { headers: { origin: BASE } });
  await page.goto(`${BASE}/studio/finanzas`);
  await page.waitForURL((u) => !u.pathname.startsWith("/studio"), { timeout: 10000 }).catch(() => {});
  check("un Amado no entra en Tus Finanzas ni recibe su pase", !page.url().includes("/studio/finanzas") && !(await ctx.cookies(BASE)).some((c) => c.name === "afr_finanzas"), page.url());
  await ctx.close();
}
{
  const { ctx, page } = await session("member-oro");
  await page.goto(`${BASE}/planes`);
  check("sin match no hay planes que pedir", (await page.locator("[data-plans-empty]").count()) === 1 && (await page.locator("[data-offer]").count()) === 0);
  await ctx.close();
}

// ── Pagos y facturas: contrato, domiciliación, transferencia con referencia, extracto del banco y factura ──
{
  const fold = async (page, title) => {
    const f = page.locator("details.ld-fold", { has: page.locator("summary", { hasText: title }) }).first();
    if (!(await f.evaluate((el) => el.open))) await f.locator("summary").first().click();
    return f;
  };
  let code = "";
  {
    const { ctx, page } = await session("member");
    await page.goto(`${BASE}/pagos`);
    await page.locator("[data-payments]").waitFor();
    const due = page.locator('li[data-payable="plan"]', { hasText: "Susurro de mirra" });
    const first = (await due.locator('[data-transfer-field="Concepto"]').innerText()).trim();
    check("el Amado ve lo que debe con el total con IVA y los datos de la transferencia", (await due.locator("[data-payable-total]").innerText()).includes("54,45") && /^\d{4}[0-9A-Z]{8}$/.test(first) && (await due.locator('[data-transfer-field="IBAN"]').count()) === 1, first);
    check("sin las claves del banco no se ofrece tarjeta ni Bizum", (await page.getByRole("button", { name: /Bizum|tarjeta/i }).count()) === 0);

    const mandate = await fold(page, "Domiciliación bancaria");
    check("sin contrato aceptado no hay orden de domiciliación que firmar", (await mandate.locator('[data-mandate="blocked"]').count()) === 1 && (await mandate.getByLabel("IBAN").count()) === 0);
    const contract = await fold(page, "Tu contrato");
    await contract.getByRole("button", { name: "Aceptar el contrato" }).click();
    await contract.getByText("Marca las dos casillas").waitFor();
    check("el contrato no se acepta sin marcar las dos casillas", true);
    await contract.getByRole("checkbox").nth(0).check();
    await contract.getByRole("checkbox").nth(1).check();
    await contract.getByRole("button", { name: "Aceptar el contrato" }).click();
    await page.getByText("Contrato aceptado").waitFor();
    await page.locator("[data-contract-accepted]").waitFor({ state: "attached" });
    check("el contrato queda aceptado con su huella", /[0-9a-f]{64}/.test(await page.locator("[data-contract-accepted]").textContent()));

    const sepa = await fold(page, "Domiciliación bancaria");
    await sepa.getByLabel("Titular de la cuenta").fill("Adrián Ejemplo Demostración");
    await sepa.getByLabel("IBAN").fill("ES91 2100 0418 4502 0005 1333");
    await sepa.getByRole("checkbox").check();
    await sepa.getByRole("button", { name: "Firmar la orden" }).click();
    await sepa.getByText("Ese IBAN no es válido").waitFor();
    check("un IBAN con el control mal no se firma, y lo escrito no se pierde", (await sepa.getByLabel("IBAN").inputValue()).endsWith("1333"));
    await sepa.getByLabel("IBAN").fill("ES91 2100 0418 4502 0005 1332");
    await sepa.getByRole("checkbox").check();
    await sepa.getByRole("button", { name: "Firmar la orden" }).click();
    await page.getByText("Orden de domiciliación firmada").waitFor();
    await page.locator('[data-mandate="signed"]').waitFor({ state: "attached" });
    const html = await page.content();
    check("la orden firmada enseña la cuenta enmascarada, nunca entera", html.includes("ES•• •••• •••• •••• 1332") && !html.replace(/\s/g, "").includes("ES9121000418450200051332"));
    await page.goto(`${BASE}/contrato`);
    check("el contrato se lee entero, con su aceptación y la orden como anexo", (await page.locator('[data-contract="accepted"]').count()) === 1 && (await page.getByText(/Referencia de la orden/).count()) === 1 && (await page.getByRole("button", { name: /Imprimir/ }).count()) === 1);

    await page.goto(`${BASE}/pagos`);
    const data = await fold(page, "Datos de facturación");
    await data.getByLabel(/Nombre completo/).fill("Adrián Ejemplo Demostración");
    await data.getByLabel(/NIF/).fill("00000000T");
    await data.getByLabel("Domicilio").fill("Calle Inventada 5");
    await data.getByRole("button", { name: "Guardar mis datos" }).click();
    await page.getByText("Datos de facturación guardados").waitFor();
    check("el Amado guarda sus datos de facturación", true);

    const item = page.locator('li[data-payable="plan"]', { hasText: "Susurro de mirra" });
    page.once("dialog", (d) => d.accept());
    await item.getByRole("button", { name: "Anular la referencia" }).click();
    await page.getByText("Referencia anulada").waitFor();
    await item.getByRole("button", { name: "Pagar por transferencia" }).click();
    await item.locator('[data-transfer-field="Concepto"]').waitFor();
    code = (await item.locator('[data-transfer-field="Concepto"]').innerText()).trim();
    check("anular una referencia y pedir otra da una referencia nueva", /^\d{4}[0-9A-Z]{8}$/.test(code) && code !== first, `${first} → ${code}`);

    const adminPage = await page.goto(`${BASE}/admin/facturacion`);
    check("un Amado no entra en Facturación", !page.url().includes("/admin/facturacion"), `${adminPage?.status()} ${page.url()}`);
    const foreign = await page.request.get(`${BASE}/facturas/00000000-0000-4000-8000-000000007601`);
    check("la factura de otra persona no existe para él (404)", foreign.status() === 404, `HTTP ${foreign.status()}`);
    const csv = await page.request.get(`${BASE}/api/admin/mandatos`);
    check("la descarga de cuentas completas es solo de dirección (403)", csv.status() === 403, `HTTP ${csv.status()}`);
    const tpv = await page.request.post(`${BASE}/api/payments/redsys/start`, { headers: { origin: BASE }, form: { code }, maxRedirects: 0 });
    check("sin TPV contratado, la ida al banco vuelve a Pagos con el motivo", tpv.status() === 303 && (tpv.headers().location ?? "").includes("/pagos?error="), `HTTP ${tpv.status()}`);
    const forged = await page.request.post(`${BASE}/api/payments/redsys/notify`, { form: { Ds_SignatureVersion: "HMAC_SHA256_V1", Ds_MerchantParameters: "e30=", Ds_Signature: "x" } });
    check("un aviso de pago inventado no mueve nada", [400, 404].includes(forged.status()), `HTTP ${forged.status()}`);
    await ctx.close();
  }
  let invoiceHref = "";
  {
    const { ctx, page } = await session("admin");
    await page.goto(`${BASE}/admin/facturacion`);
    await page.locator("[data-admin-invoicing]").waitFor();
    check("Facturación enseña el cobro abierto del Amado con su referencia", (await page.locator(`[data-pending-payment="${code}"]`).count()) === 1);
    check("y dice qué formas de pago faltan por activar", (await page.locator('[data-billing-state="falta"]').count()) >= 3);

    // Un extracto Cuaderno 43 con tres movimientos: el pago del Amado, un cargo y un abono que no es de nadie.
    const row = (sign, cents, concept) => [`22    2088261207261207${"02007"}${sign}${String(cents).padStart(14, "0")}${"0".repeat(10)}${" ".repeat(28)}`, `2301${concept.padEnd(38)}${" ".repeat(38)}`];
    const q43 = [`11${" ".repeat(78)}`, ...row("2", 5445, `TRANSF ${code.slice(0, 4)} ${code.slice(4)}`), ...row("1", 300, "COMISION"), ...row("2", 9999, "ABONO SIN REFERENCIA"), `33${" ".repeat(78)}`].join("\r\n");
    const statement = await fold(page, "Extracto del banco");
    await statement.locator('input[type="file"]').setInputFiles({ name: "extracto.q43", mimeType: "text/plain", buffer: Buffer.from(q43, "latin1") });
    await statement.getByRole("button", { name: /Leer el extracto/ }).click();
    await statement.locator("[data-statement-result]").waitFor();
    const summary = await statement.locator("[data-statement-result]").innerText();
    check("el extracto casa solo el cobro con referencia e importe exactos", /2 abonos leídos\. 1 cobros casados/.test(summary), summary);
    await page.locator(`[data-pending-payment="${code}"]`).waitFor({ state: "detached" });

    const draft = page.locator("li[data-draft]", { hasText: "Susurro de mirra" });
    await draft.waitFor({ state: "attached" });
    check("el cobro deja preparado el borrador de su factura, sin número", (await draft.innerText()).includes("54,45") && (await draft.innerText()).includes(code));
    const issuedBefore = await page.locator("li[data-issued]").count();
    page.once("dialog", (d) => d.accept());
    await draft.getByRole("button", { name: "Emitir", exact: true }).click();
    await page.getByText("Factura emitida").waitFor();
    await page.waitForFunction((n) => document.querySelectorAll("li[data-issued]").length === n + 1, issuedBefore);
    const mine = page.locator("li[data-issued]", { hasText: "Adrián Ejemplo Demostración" }).first();
    const number = await mine.getAttribute("data-issued");
    check("al emitirla recibe el siguiente número de la serie", new RegExp(`^A-\\d{4}-${String(issuedBefore + 1).padStart(6, "0")}$`).test(number ?? ""), String(number));
    invoiceHref = await mine.locator('a[href^="/facturas/"]').getAttribute("href"); // el panel puede estar plegado: se lee el enlace, no se pulsa
    await page.goto(`${BASE}${invoiceHref}`);
    const sheet = page.locator('[data-invoice="issued"]');
    check("la factura lleva emisor, destinatario con NIF, IVA desglosado, total y huella", (await sheet.getAttribute("data-invoice-code")) === number && (await sheet.locator("[data-invoice-total]").innerText()).includes("54,45") && (await sheet.getByText("NIF 00000000T").count()) === 1 && (await sheet.getByText(/IVA 21/).count()) >= 1 && /[0-9a-f]{64}/.test(await sheet.innerText()));

    await page.goto(`${BASE}/admin/facturacion`);
    const leo = page.locator('li[data-issued="A-' + new Date().getFullYear() + '-000001"]');
    await (await fold(page, "Facturas emitidas")).waitFor();
    if (await leo.count()) {
      page.once("dialog", (d) => d.accept("Concepto equivocado"));
      await leo.getByRole("button", { name: "Rectificar" }).click();
      await page.getByText("Rectificativa emitida").waitFor();
      await page.locator('li[data-issued^="R-"]').first().waitFor({ state: "attached" });
      check("una emitida se corrige con una rectificativa en su propia serie, y ya no ofrece rectificarla otra vez", (await leo.getByRole("button", { name: "Rectificar" }).count()) === 0 && (await leo.getByRole("button", { name: /Borrar/ }).count()) === 0);
    } else check("una emitida se corrige con una rectificativa en su propia serie, y ya no ofrece rectificarla otra vez", false, "no encontré la primera factura del año");

    const csv = await page.request.get(`${BASE}/api/admin/mandatos`);
    const body = await csv.text();
    check("dirección descarga las órdenes vivas con la cuenta completa", csv.status() === 200 && (csv.headers()["content-type"] ?? "").includes("text/csv") && body.includes("adrian.m") && body.includes("ES91 2100 0418 4502 0005 1332"), `HTTP ${csv.status()}`);
    await page.goto(`${BASE}/admin`);
    await page.getByText("mandates.exported").first().waitFor();
    check("y esa descarga queda en la auditoría", true);
    await ctx.close();
  }
  {
    const { ctx, page } = await session("member");
    await page.goto(`${BASE}/pagos`);
    await page.locator("[data-payments]").waitFor();
    check("cobrado el pedido, el Amado ya no lo debe", (await page.locator('li[data-payable="plan"]', { hasText: "Susurro de mirra" }).count()) === 0);
    check("y tiene su factura para verla e imprimirla", (await page.locator("li[data-my-invoice]").count()) === 1 && (await page.locator(`a[href="${invoiceHref}"]`).count()) === 1);
    const own = await page.goto(`${BASE}${invoiceHref}`);
    check("el Amado abre su propia factura", own?.status() === 200 && (await page.locator('[data-invoice="issued"]').count()) === 1);
    await page.goto(`${BASE}/planes`);
    check("el pedido pasa a cobrado, a la espera de la entrega", (await page.locator('li[data-order="paid"]', { hasText: "Susurro de mirra" }).count()) === 1);
    await ctx.close();
  }
  {
    const { ctx, page } = await session("professional");
    await page.goto(`${BASE}/pagos`);
    await page.locator("[data-payments]").waitFor();
    check("la Amante tiene su propia página de pagos, con su contrato de Amante por aceptar", (await page.getByRole("button", { name: "Aceptar el contrato" }).count()) === 1);
    await page.goto(`${BASE}/contrato`);
    check("su contrato es el de Amante", (await page.getByText(/Amante · versión/).count()) === 1 && (await page.locator('[data-contract="pending"]').count()) === 1);
    await ctx.close();
  }
}

// ── La cuenta de un club (Templo), su casa y lo que decide cada Amante ──
{
  const fold = async (page, title) => {
    const f = page.locator("details.ld-fold", { has: page.locator("summary", { hasText: title }) }).first();
    if (!(await f.evaluate((el) => el.open))) await f.locator("summary").first().click();
    return f;
  };
  const SLUG = "templo-de-venus-madrid";
  {
    const { ctx, page } = await session("temple");
    await page.locator("[data-temple-panel]").waitFor();
    check("la cuenta de un club entra a su panel, con su Templo en la red y su logotipo", page.url().endsWith("/templo") && (await page.locator('[data-temple-panel="affiliated"]').count()) === 1 && (await page.locator('img[alt^="Logotipo de"]').count()) >= 1);
    check("ve su casa: quién figura y a quién ha invitado, y nada más de nadie", (await page.locator('[data-house-member="active"][data-alias="isis.dorada"]').count()) === 1 && (await page.locator('[data-house-member="invited"][data-alias="valeria.noir"]').count()) === 1 && !/€|ingres|mensaje/i.test(await (await fold(page, "Amantes de la casa")).innerText()));
    const outside = [];
    for (const path of ["/feed", "/explorar", "/perfil/valeria.noir", "/mensajes", "/studio", "/admin", "/pagos", "/portal-rojo", "/templos"]) {
      await page.goto(`${BASE}${path}`);
      await page.waitForURL((u) => u.pathname === "/templo", { timeout: 10000 }).catch(() => {});
      if (new URL(page.url()).pathname !== "/templo") outside.push(path);
    }
    check("la cuenta de un club no entra en ninguna pantalla de personas", outside.length === 0, outside.join(", "));
    const api = await page.request.get(`${BASE}/api/feed`);
    check("ni lee el feed por la API (401)", api.status() === 401, `HTTP ${api.status()}`);

    await page.goto(`${BASE}/templo`);
    const ficha = await fold(page, "La ficha del club");
    await ficha.getByLabel("Web").fill("http://sin-cifrar.example");
    await ficha.getByRole("button", { name: "Guardar la ficha" }).click();
    await ficha.getByText("tiene que empezar por https://").waitFor();
    check("una web sin https no se guarda, y lo escrito no se pierde", (await ficha.getByLabel("Horario").inputValue()).length > 0);
    await ficha.getByLabel("Web").fill("https://templo-de-venus.example");
    await ficha.getByLabel("Horario").fill(`De jueves a domingo, de 22:00 a 06:00 · ${RUN}`);
    await ficha.getByRole("button", { name: "Guardar la ficha" }).click();
    await page.getByText("Ficha guardada").waitFor();
    check("el club edita su propia ficha", true);

    const logo = await fold(page, "Logotipo");
    await logo.locator('input[type="file"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') });
    await logo.getByRole("button", { name: /logotipo/i }).first().click();
    await logo.getByText("PNG, JPEG o WebP").first().waitFor();
    check("un SVG disfrazado de PNG no entra como logotipo", true);
    const img = await page.request.get(`${BASE}/api/templos/${SLUG}/logo`);
    check("el logotipo se sirve como imagen, sin dejar que el navegador lo interprete como otra cosa", img.status() === 200 && img.headers()["content-type"] === "image/png" && img.headers()["x-content-type-options"] === "nosniff", `HTTP ${img.status()} ${img.headers()["content-type"]}`);

    const house = await fold(page, "Amantes de la casa");
    await house.getByLabel("Alias de la Amante").fill("adrian.m");
    await house.getByRole("button", { name: "Invitar a la casa" }).click();
    await house.getByText("No hay ninguna Amante con ese alias").waitFor();
    check("el club no puede invitar a un Amado", true);
    await house.getByLabel("Alias de la Amante").fill("@afro.dita");
    await house.getByRole("button", { name: "Invitar a la casa" }).click();
    await page.getByText("Invitación enviada").waitFor();
    await page.locator('[data-house-member="invited"][data-alias="afro.dita"]').waitFor();
    check("invita a una Amante por su alias y queda a la espera de ella", true);
    const commission = await fold(page, "Comisión de la casa");
    check("el club ve su comisión por meses, pagada por AFRODITAS, sin el detalle de nadie", (await commission.locator("[data-commission-month]").count()) >= 1 && /19,00/.test(await commission.innerText()) && /A ninguna Amante se le descuenta nada|lo que cobra cada Amante no cambia/.test(await commission.innerText()) && !/isis|@/i.test(await commission.locator("[data-house-commissions]").innerText()));
    check("en su panel no hay nada que cobrar a nadie", (await page.getByText(/comisi[oó]n|porcentaje de lo que gane/i).count()) >= 1 && (await page.getByRole("button", { name: /cobrar|comisi/i }).count()) === 0);
    await ctx.close();
  }
  {
    const { ctx, page } = await session("professional");
    await page.goto(`${BASE}/studio/templos`);
    const invite = page.locator(`[data-my-house="invited"][data-temple="${SLUG}"]`);
    await invite.waitFor();
    check("a la Amante se le dice que la casa cobra una comisión de AFRODITAS y que a ella no se le descuenta nada", /a ti no se te descuenta nada/.test((await page.locator("[data-house-disclosure]").textContent()) ?? ""));
    await page.goto(`${BASE}/perfil/valeria.noir`);
    check("una invitación sin aceptar no pone la casa en su perfil", (await page.locator("[data-profile-house]").count()) === 0);
    await page.goto(`${BASE}/studio/templos`);
    await page.locator(`[data-my-house="invited"][data-temple="${SLUG}"]`).getByRole("button", { name: "Aceptar" }).click();
    await page.getByText("Ya figuras en la casa").waitFor();
    await page.locator(`[data-my-house="active"][data-temple="${SLUG}"]`).waitFor({ state: "attached" });
    check("la Amante acepta la invitación del Templo: solo ella puede", true);
    await page.goto(`${BASE}/perfil/valeria.noir`);
    const card = page.locator(`[data-profile-house="${SLUG}"]`);
    check("los datos del club salen en su perfil como medio de contacto de la casa", (await card.count()) === 1 && ((await card.textContent()) ?? "").includes("+34 600 000 000")); // el panel está plegado: se lee el texto, no lo visible
    await page.goto(`${BASE}/studio/templos`);
    await (await fold(page, "Casas")).getByRole("button", { name: "No enseñarla en mi perfil" }).click();
    await page.getByText("Ya no sale en tu perfil").waitFor();
    await page.goto(`${BASE}/perfil/valeria.noir`);
    check("y deja de salir en su perfil cuando ella lo apaga", (await page.locator("[data-profile-house]").count()) === 0);
    await ctx.close();
  }
  {
    const { ctx, page } = await session("member");
    await page.goto(`${BASE}/templos/${SLUG}`);
    const faces = page.locator("[data-house-faces] a");
    await faces.first().waitFor({ state: "attached" });
    const names = await faces.allTextContents();
    check("la ficha del Templo enseña su logotipo, sus datos y las Amantes que han aceptado figurar", names.includes("Valeria Noir") && names.includes("Isis Dorada") && !names.includes("Dita Marén") && (await page.locator("[data-temple-contact]").textContent()).includes("Calle Inventada 12") && (await page.locator('img[alt^="Logotipo de"]').count()) === 1, names.join(", "));
    await page.goto(`${BASE}/perfil/isis.dorada`);
    check("un Amado que ve la red ve la casa en el perfil de la Amante", (await page.locator(`[data-profile-house="${SLUG}"]`).count()) === 1);
    await ctx.close();
  }
  {
    const { ctx, page } = await session("member-oro");
    await page.goto(`${BASE}/perfil/isis.dorada`);
    check("quien no ve la red de Templos tampoco ve la casa en un perfil", (await page.locator("[data-profile-house]").count()) === 0 && (await page.getByText("Templo de Venus").count()) === 0);
    await ctx.close();
  }
  {
    const { ctx, page } = await session("professional");
    await page.goto(`${BASE}/studio/templos`);
    page.once("dialog", (d) => d.accept());
    await (await fold(page, "Casas")).getByRole("button", { name: "Dejar la casa" }).click();
    await page.getByText("Has dejado la casa").waitFor();
    await page.locator(`[data-my-house][data-temple="${SLUG}"]`).waitFor({ state: "detached" });
    check("la Amante deja la casa cuando quiere, con un botón", true);
    await ctx.close();
  }
  {
    const { ctx, page } = await session("temple");
    await page.locator("[data-temple-panel]").waitFor();
    check("el club ve que ella se ha ido, y no puede volver a invitarla enseguida", (await page.locator('[data-house-member="ended"]', { hasText: "@valeria.noir · dejó la casa" }).count()) === 1);
    const house = await fold(page, "Amantes de la casa");
    await house.getByLabel("Alias de la Amante").fill("valeria.noir");
    await house.getByRole("button", { name: "Invitar a la casa" }).click();
    await house.getByText(/No puedes volver a invitarla hasta pasados 30 días/).waitFor();
    check("nadie insiste: la invitación repetida se rechaza", true);
    await ctx.close();
  }
}

// ── Estudio de contenido: partir de un archivo propio, con el botón de información ──
{
  const { ctx, page } = await session("professional");
  await page.goto(`${BASE}/studio/contenido`);
  const info = page.locator("[data-source-info]");
  const glow = await info.evaluate((el) => {
    const s = getComputedStyle(el);
    return { bg: s.backgroundImage, w: el.getBoundingClientRect().width, shadow: s.boxShadow };
  });
  check("el botón de información es una «i» verde encendida, de tamaño táctil", (await info.innerText()).trim() === "i" && /25, 255, 140/.test(glow.bg + glow.shadow) && glow.w >= 44, `${Math.round(glow.w)} px`);
  await info.click();
  const dialog = page.locator("dialog[open]", { has: page.locator("[data-source-info-dialog]") });
  await dialog.waitFor();
  check("abre un cuadro de diálogo que dice qué se adjunta y que el archivo no se sube", /No se sube/.test(await dialog.innerText()) && /foto/i.test(await dialog.innerText()) && /vídeo/i.test(await dialog.innerText()));
  await dialog.getByRole("button", { name: "Entendido" }).click();
  await dialog.waitFor({ state: "detached" }).catch(() => {});
  // Una foto de prueba hecha en el navegador: 1600×1200.
  const png = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 1200;
    const g = c.getContext("2d");
    g.fillStyle = "#b0306a";
    g.fillRect(0, 0, 1600, 1200);
    g.fillStyle = "#fff";
    g.fillRect(700, 500, 200, 200);
    const b = await new Promise((r) => c.toBlob(r, "image/png"));
    return Array.from(new Uint8Array(await b.arrayBuffer()));
  });
  let uploaded = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && (r.postDataBuffer()?.length ?? 0) > 20000) uploaded++;
  });
  await page.locator('[data-source-picker] input[type="file"]').setInputFiles({ name: `azotea-${RUN}.png`, mimeType: "image/png", buffer: Buffer.from(png) });
  await page.locator('[data-source-card="foto"]').waitFor();
  const crops = await page.locator("[data-source-derived] a[download]").evaluateAll((as) => as.map((a) => a.getAttribute("download")));
  check("de una foto salen tres recortes para redes, hechos en el dispositivo", (await page.locator("[data-source-summary]").innerText()).includes("Foto horizontal · 1600×1200") && crops.length === 3 && crops.every((c) => /-(historia|feed|cuadrado)\.jpg$/.test(c ?? "")), crops.join(", "));
  await page.getByLabel("Describe la pieza").fill(`Portada con luz de atardecer ${RUN}`);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Generar" }).click();
  await page.getByText("Pieza en cola").waitFor();
  const job = page.locator('[data-job-source="foto"]', { hasText: `azotea-${RUN}.png` });
  await job.waitFor();
  check("la pieza guarda la ficha del archivo y el adjunto se vacía", (await page.locator('[data-source-picker="vacio"]').count()) === 1 && (await job.innerText()).includes("1600×1200"));
  check("el archivo no ha salido del navegador", uploaded === 0, `${uploaded} envíos grandes`);
  await page.locator('[data-source-picker] input[type="file"]').setInputFiles({ name: "guion.txt", mimeType: "text/plain", buffer: Buffer.from(`Plano uno: copa de champán ${RUN}. Plano dos: cortina al viento.`) });
  await page.locator('[data-source-card="texto"]').waitFor();
  await page.getByLabel("Describe la pieza").fill("Vídeo vertical con este guion");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Generar" }).click();
  await page.getByText(`Plano uno: copa de champán ${RUN}`).waitFor();
  check("de un texto, su guion viaja con la descripción de la pieza", (await page.getByText("Guion adjunto:").count()) >= 1);
  await ctx.close();
}

// ── Tu perfil y tu camino en El Portal Rojo: cada Amante con su voz y su siguiente paso ──
{
  const fold = async (page, title) => {
    const f = page.locator("details.ld-fold", { has: page.locator("summary", { hasText: title }) }).first();
    if (!(await f.evaluate((el) => el.open))) await f.locator("summary").first().click();
    return f;
  };
  {
    const { ctx, page } = await session("professional");
    await page.goto(`${BASE}/studio`);
    const home = page.locator("[data-portal-path]").first();
    await home.waitFor({ state: "attached" });
    check("el Panel enseña a la Amante su camino en El Portal Rojo, con su nivel", (await home.getAttribute("data-portal-path")) === "diosa" && (await home.getAttribute("data-path-done")) === "8");
    await page.goto(`${BASE}/studio/perfil`);
    await page.locator("[data-studio-profile]").waitFor();
    const path = await fold(page, "Tu camino en");
    check("ve los ocho pasos, lo que gana con cada uno y que no cuenta encuentros", (await path.locator("[data-path-step]").count()) === 8 && /149 €/.test(await path.innerText()) && /80 %/.test(await path.innerText()) && /no premia encuentros/.test(await path.innerText()));
    const form = page.locator("form", { has: page.getByLabel("Tu frase") });
    const motto = `Sin prisa y con memoria ${RUN}`;
    await form.getByLabel("Tu frase").fill(motto);
    const story = await form.getByLabel("Tu historia").inputValue();
    await form.getByLabel("Tu historia").fill(`${story}\n\nMe gustan las menores de edad.`);
    await form.getByRole("button", { name: "Guardar mi perfil" }).click();
    await form.getByRole("alert").waitFor();
    check("el filtro de la casa no deja guardar una historia que nombra a menores, y lo escrito no se pierde", (await form.getByLabel("Tu frase").inputValue()) === motto);
    await form.getByLabel("Tu historia").fill(story);
    await form.getByRole("button", { name: "Guardar mi perfil" }).click();
    await page.getByText("Perfil guardado").waitFor();
    await page.goto(`${BASE}/perfil/valeria.noir`);
    check("la Amante escribe su propio perfil y su frase sale bajo su nombre", ((await page.locator("[data-profile-motto]").textContent()) ?? "").includes(motto));
    await ctx.request.post(`${BASE}/api/auth/portal`, { headers: { origin: BASE } });
    await page.goto(`${BASE}/portal-rojo`);
    const inside = page.locator("[data-portal-path]");
    await inside.waitFor({ state: "attached" });
    check("dentro del palacio ve su camino", (await inside.locator("[data-path-step]").count()) === 8 && ((await inside.locator("[data-path-level]").textContent()) ?? "").includes("Diosa del Portal"));
    await ctx.close();
  }
  {
    const { ctx, page } = await session("member");
    await page.goto(`${BASE}/perfil/ishtar.rouge`);
    check("quien visita a una Amante lee su frase y su historia", ((await page.locator("[data-profile-motto]").textContent()) ?? "").includes("Primero se firma") && ((await page.locator("[data-profile-story]").textContent()) ?? "").includes("vengo del teatro"));
    check("el camino de ella no se enseña a nadie más", (await page.locator("[data-portal-path]").count()) === 0);
    await page.goto(`${BASE}/studio/perfil`);
    await page.waitForURL((u) => !u.pathname.startsWith("/studio"), { timeout: 10000 }).catch(() => {});
    check("un Amado no entra a editar el perfil de nadie", !page.url().includes("/studio/perfil"), page.url());
    await ctx.request.post(`${BASE}/api/auth/portal`, { headers: { origin: BASE } });
    await page.goto(`${BASE}/portal-rojo`);
    await page.locator("[data-sala]").first().waitFor();
    check("al Amado no se le enseña ningún camino dentro del palacio", (await page.locator("[data-portal-path]").count()) === 0);
    await ctx.close();
  }
}

// ── Modo gratis: la casa lleva a El Portal Rojo, después la escalera, después la publicidad ──
{
  const openFold = async (page, title) => {
    const f = page.locator("details.ld-fold", { has: page.locator("summary", { hasText: title }) }).first();
    if (!(await f.evaluate((el) => el.open))) await f.locator("summary").first().click();
    return f;
  };
  {
    const { ctx, page } = await session("member-free");
    const invite = page.locator('[data-house-invite="full"]');
    await invite.waitFor();
    const rungs = await invite.locator("[data-rung]").evaluateAll((els) => els.map((e) => e.getAttribute("data-rung")));
    check("en modo gratis la casa invita primero a El Portal Rojo y después baja: Macho Alfa, Ultra, Oro", ((await invite.locator("h2").textContent()) ?? "").includes("El Portal Rojo") && rungs.join(",") === "macho-alfa,ultra,oro", rungs.join(","));
    const ad = page.locator("[data-ad]").first();
    await ad.waitFor();
    const order = await page.evaluate(() => {
      const a = document.querySelector("[data-house-invite]");
      const b = document.querySelector("[data-ad]");
      return a && b ? Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) : false;
    });
    check("la invitación de la casa va antes que el anuncio", order);
    const adText = (await ad.textContent()) ?? "";
    check("el anuncio dice «Publicidad», quién lo paga y por qué se ve", /^Publicidad · \S/.test(adText.trim()) && /Por qué ves esto/.test(adText) && (await ad.getAttribute("data-ad-reason")) === "interest", adText.slice(0, 80));
    await ad.locator("[data-ad-why] summary").click();
    check("y cómo quitarla: con cualquier paquete", (await ad.getByRole("link", { name: "Quitar la publicidad" }).getAttribute("href")) === "/membresias" && /nunca se usan tus 33 experiencias/.test(adText));
    const link = ad.locator('a[href^="/api/ads/"]');
    check("el enlace del anuncio pasa por la casa y va marcado como patrocinado", /sponsored/.test((await link.getAttribute("rel")) ?? "") && (await link.getAttribute("target")) === "_blank");
    const go = await ctx.request.get(`${BASE}${await link.getAttribute("href")}`, { maxRedirects: 0 });
    check("pulsarlo lleva a la web de la empresa, y el enlace se abre sin decir de dónde viene", go.status() === 303 && (go.headers().location ?? "").startsWith("https://example.com") && /noreferrer/.test((await link.getAttribute("rel")) ?? "") && (await link.getAttribute("referrerpolicy")) === "no-referrer", `${go.status()} ${go.headers().location}`);
    await page.goto(`${BASE}/explorar`);
    check("en Explorar también hay un anuncio, bajo los perfiles", (await page.locator("[data-ad]").count()) === 1);
    await page.goto(`${BASE}/membresias`);
    await page.locator("[data-plan]").first().waitFor();
    const plans = await page.locator("[data-plan]").evaluateAll((els) => els.map((e) => e.getAttribute("data-plan")));
    check("Membresías ordena los paquetes de arriba abajo, con El Portal Rojo el primero", plans.join(",") === "portal-rojo,macho-alfa,ultra,oro", plans.join(","));
    check("y dice que en modo gratis hay publicidad", /En modo gratis ves publicidad/.test((await page.locator("[data-membership-status]").textContent()) ?? ""));
    await page.goto(`${BASE}/ajustes`);
    const prefs = await openFold(page, "Publicidad");
    const boxes = prefs.locator("[data-ad-interests] input[type=checkbox]");
    const labels = ((await prefs.locator("[data-ad-interests]").textContent()) ?? "");
    check("en Ajustes marca sus intereses de una lista cerrada, sin nada íntimo", (await boxes.count()) === 10 && !/erótica|lencería/i.test(labels) && (await boxes.evaluateAll((els) => els.filter((e) => e.checked).length)) === 5);
    await prefs.getByRole("button", { name: "Quitar todos" }).click();
    await page.getByText("Sin intereses marcados").waitFor();
    await page.goto(`${BASE}/feed`);
    await page.locator("[data-ad]").first().waitFor();
    check("sin intereses, el anuncio ya no se elige para él: sale por turno", (await page.locator("[data-ad]").first().getAttribute("data-ad-reason")) === "rotation");
    // Colecciones: lo abierto se ve; Sexual y Explícita, cerradas para quien no está suscrito.
    await page.goto(`${BASE}/perfil/nyx.sirena`);
    await page.locator("[data-collections]").waitFor();
    const counts = ((await page.locator("[data-collections]").textContent()) ?? "");
    check("el perfil de una Amante enseña sus colecciones: la abierta y las dos de pago", /Abierta · \d+/.test(counts) && /Sexual · 1 · suscriptores/.test(counts) && /Explícita · 1 · suscriptores/.test(counts), counts);
    check("a quien no está suscrito no le llega ninguna imagen de pago", (await page.locator('img[src*="-reservado"]').count()) === 0 && (await page.locator('img[src*="nyx-diosa"]').count()) >= 1);
    await ctx.close();
  }
  {
    // Con un paquete, por pequeño que sea, no hay publicidad; la casa solo le enseña su siguiente puerta.
    const { ctx, page } = await session("member-oro");
    await page.locator('[data-house-invite="line"]').waitFor();
    check("con Oro no hay publicidad en Inicio ni en Explorar", (await page.locator("[data-ad]").count()) === 0);
    check("y la casa le señala El Portal Rojo como siguiente puerta", /El Portal Rojo/.test((await page.locator('[data-house-invite="line"]').textContent()) ?? ""));
    await page.goto(`${BASE}/explorar`);
    await page.getByRole("heading", { name: /Explorar/ }).waitFor();
    check("ni en Explorar", (await page.locator("[data-ad]").count()) === 0);
    await ctx.close();
  }
  {
    const { ctx, page } = await session("member");
    await page.locator("article").first().waitFor();
    check("con El Portal Rojo no hay publicidad ni nada más que ofrecer", (await page.locator("[data-ad]").count()) === 0 && (await page.locator("[data-house-invite]").count()) === 0);
    await page.goto(`${BASE}/perfil/nyx.sirena`);
    await page.locator("[data-collections]").waitFor();
    check("el suscriptor sí ve la pieza de pago de la Colección Sexual, marcada como imagen de IA", (await page.locator('img[src*="nyx-reservado"]').count()) >= 1);
    await page.goto(`${BASE}/admin/publicidad`);
    await page.waitForURL((u) => !u.pathname.startsWith("/admin"), { timeout: 10000 }).catch(() => {});
    check("un Amado no entra al panel de publicidad", !page.url().includes("/admin/publicidad"), page.url());
    await ctx.close();
  }
  {
    // Una empresa pide su campaña sin cuenta; lo prohibido no pasa.
    const { ctx, page } = await session(null);
    await page.goto(`${BASE}/anunciate`);
    const form = page.locator('[data-ad-request="form"]');
    await form.waitFor();
    const brand = `Bodega de Prueba ${RUN}`;
    await form.getByLabel("Empresa o marca").fill(brand);
    await form.getByLabel("Correo o teléfono de contacto").fill("marketing@bodega-de-prueba.example");
    await form.getByLabel("Qué anuncias").selectOption("gastronomia");
    await form.getByLabel("Titular").fill("Acompañantes de lujo para tu cena");
    await form.getByLabel("Texto", { exact: true }).fill("Cena de siete pasos en el centro de Madrid, con reserva previa.");
    await form.getByLabel("Enlace (https)").fill("https://example.com/cena");
    await form.getByRole("button", { name: "Pedir la campaña" }).click();
    await form.getByRole("alert").waitFor();
    check("no se admite un anuncio de servicios sexuales, y lo escrito no se pierde", /servicios sexuales/.test((await form.getByRole("alert").textContent()) ?? "") && (await form.getByLabel("Empresa o marca").inputValue()) === brand);
    await form.getByLabel("Titular").fill("Cena de siete pasos con vistas");
    await form.getByRole("button", { name: "Pedir la campaña" }).click();
    await page.locator('[data-ad-request="sent"]').waitFor();
    check("una empresa pide su campaña sin cuenta y queda a la espera de Dirección", true);
    await ctx.close();

    const admin = await session("admin");
    await admin.page.goto(`${BASE}/admin/publicidad`);
    const mine = admin.page.locator("[data-campaign]", { hasText: brand });
    await mine.waitFor();
    check("Dirección ve la solicitud sin revisar", (await mine.getAttribute("data-status")) === "requested");
    const market = await openFold(admin.page, "Estudio de mercado");
    const watch = ((await market.locator('[data-market-row="relojeria"]').textContent()) ?? "");
    check("el estudio de mercado da cifras sumadas y calla las pequeñas", /5 cuentas/.test((await market.locator('[data-market-row="gastronomia"]').textContent()) ?? "") && /menos de 5/.test(watch), watch.slice(0, 90));
    await mine.getByLabel("Precio acordado (€, sin IVA)").fill("450");
    await mine.getByLabel("Días").fill("20");
    await mine.getByRole("button", { name: "Activar ahora" }).click();
    await admin.page.getByText("Campaña activa").waitFor();
    const running = await openFold(admin.page, "Campañas");
    const live = running.locator("[data-campaign]", { hasText: brand });
    await live.waitFor();
    check("al activarla, la campaña empieza a enseñarse con su precio acordado", (await live.getAttribute("data-live")) === "true" && /450 €/.test((await live.textContent()) ?? ""));
    await live.getByRole("button", { name: "Terminar" }).click();
    await admin.page.getByText("Campaña terminada").waitFor();
    check("y Dirección la termina cuando quiere", true);
    await admin.ctx.close();
  }
}

// ── Morgan, la lista de precios y el muro de fantasías ──
{
  const openFold = async (page, title) => {
    // El más interior: un pliegue dentro de otro también «contiene» ese rótulo.
    const f = page.locator("details.ld-fold", { has: page.locator("summary", { hasText: title }) }).last();
    if (!(await f.evaluate((el) => el.open))) await f.locator("summary").first().click();
    return f;
  };
  {
    const { ctx, page } = await session("professional");
    await ctx.request.post(`${BASE}/api/auth/finanzas`, { headers: { origin: BASE } });
    await page.goto(`${BASE}/studio/finanzas`);
    const morgan = page.locator('[data-morgan="amante"]');
    await morgan.waitFor();
    // El parte y la lista de lo que puede ofrecer: lo que Morgan le propone.
    const text = `${(await morgan.locator("[data-morgan-brief]").textContent()) ?? ""} ${(await morgan.locator("[data-morgan-options]").textContent().catch(() => "")) ?? ""}`;
    check("Morgan le da a la Amante su parte de la semana, con sus cifras y sin porcentajes del reparto", (await morgan.locator("[data-morgan-brief] li").count()) >= 2 && !/\d\s?%/.test(text) && !/\b(encuentros?|citas?)\b/i.test(text), text.slice(0, 90));
    await morgan.getByLabel("Pregunta a Morgan").fill("¿Qué plan me conviene publicar esta semana?");
    await morgan.getByRole("button", { name: "Preguntar" }).click();
    const answer = morgan.locator("[data-morgan-answer]");
    await answer.waitFor();
    check("Morgan contesta como IA, rotulado como simulación, y solo propone", (await answer.getAttribute("data-morgan-answer")) === "simulation" && /Morgan \(IA, simulación\)/.test((await answer.textContent()) ?? "") && /Propone; no cambia precios/.test((await answer.textContent()) ?? ""));
    check("la Amante tiene su guía de cómo cobra", (await page.locator('[data-payout-guide="amante"]').count()) === 1);
    await page.goto(`${BASE}/precios`);
    await page.locator("[data-price-notice]").waitFor();
    check("la lista de precios de la Amante enseña su cuota con IVA", /229,90 €/.test((await page.locator('[data-price="diosa-gestion"]').textContent()) ?? ""));
    await ctx.close();
  }
  {
    const { ctx, page } = await session("admin");
    await page.goto(`${BASE}/admin/finanzas`);
    const dir = page.locator('[data-morgan="director"]');
    await dir.waitFor();
    check("el Director General ve el reparto del ecosistema, del ingreso a lo que queda sin asignar", (await dir.locator("[data-morgan-distribution] > div").count()) === 13);
    const split = await openFold(page, "Porcentajes del reparto");
    // Porcentajes de ejemplo para la prueba; no son los de la casa.
    for (const [label, value] of [["Costes directos y de cobro (%)", "5"], ["Reserva del Director General (%)", "5"], ["Amante que llega sola (%)", "12"], ["Amante de un colaborador (%)", "9"], ["Su colaborador (%)", "3"], ["Socio (%)", "30"], ["La sociedad (%)", "30"]]) await split.getByLabel(label).fill(value);
    await split.getByRole("button", { name: "Guardar reparto" }).click();
    await page.getByText("Reparto guardado").waitFor();
    await dir.locator('[data-morgan-switch="off"]').click();
    await page.getByText("Morgan reparte desde ahora").waitFor();
    await dir.locator('[data-morgan-switch="on"]').waitFor();
    check("guarda los porcentajes en su panel y enciende el reparto", /Morgan reparte desde el/.test((await dir.textContent()) ?? ""));
    await page.goto(`${BASE}/admin/publicidad`);
    const sales = page.locator("[data-ad-sales]");
    await sales.waitFor({ state: "attached" });
    const gold = await sales.locator(".eyebrow").first().evaluate((el) => getComputedStyle(el).color);
    check("las pautas publicitarias tienen sus tres paquetes y sus guías, en oro", (await sales.locator("[data-ad-package]").count()) === 3 && (await sales.locator("[data-ad-guide]").count()) === 2 && gold === "rgb(243, 207, 122)", gold);
    await page.goto(`${BASE}/admin/finanzas`);
    await page.locator('[data-morgan-switch="on"]').click();
    await page.getByText("Morgan deja de repartir").waitFor();
    await ctx.close();
  }
  {
    const { ctx, page } = await session("member");
    await page.goto(`${BASE}/admin/finanzas`);
    await page.waitForURL((u) => !u.pathname.startsWith("/admin"), { timeout: 10000 }).catch(() => {});
    check("un Amado no llega al reparto", !page.url().includes("/admin/finanzas"));
    await page.goto(`${BASE}/precios`);
    await page.locator("[data-price-notice]").waitFor();
    const prices = await page.locator('[data-price-list="paquetes"] [data-price]').evaluateAll((els) => els.map((e) => `${e.getAttribute("data-price")}:${e.querySelector(".data")?.textContent?.trim()}`));
    const whole = (await page.locator("main, body").first().textContent()) ?? "";
    check("la lista de precios enseña cada paquete con IVA, de mayor a menor, y dice que un encuentro no tiene precio", prices.join(" | ") === "portal-rojo:1.802,90 € | macho-alfa:713,90 € | ultra:301,29 € | oro:119,79 €" && /Un encuentro no tiene precio aquí/.test(whole), prices.join(" | "));
    check("y no enseña márgenes ni repartos", !/Director General|reparto|comisión de la casa/i.test(whole));
    // El muro de fantasías.
    await page.goto(`${BASE}/fantasias`);
    const wall = page.locator("[data-fantasy-wall] > li");
    await wall.first().waitFor();
    const nicks = await page.locator("[data-fantasy-nick]").allInnerTexts();
    check("el muro enseña las fantasías publicadas, firmadas con apodo y no con el alias", (await wall.count()) === 5 && nicks.includes("Arquitecto_39") && !nicks.some((n) => /adrian\.m|leo\.park/.test(n)), nicks.join(","));
    const form = await openFold(page, "Cuenta la tuya");
    const mine = `Que me lea en voz baja una carta suya mientras llueve ${RUN}`;
    await form.getByLabel("Tu fantasía").fill(mine);
    const send = form.getByRole("button", { name: "Enviar al muro" });
    check("sin marcar el permiso expreso no se puede enviar", await send.isDisabled());
    await form.getByRole("checkbox").check();
    await send.click();
    await page.getByText("Enviada a revisión").waitFor();
    await page.reload();
    check("enviada, espera revisión y todavía no está en el muro", (await page.locator("[data-fantasy-wall]").getByText(mine).count()) === 0 && (await page.locator('[data-fantasy-own] [data-status="pending"]').count()) === 1);

    const adm = await session("admin");
    await adm.page.goto(`${BASE}/fantasias`);
    const pending = adm.page.locator("[data-fantasy-pending] > li", { hasText: mine });
    await pending.waitFor();
    await pending.getByRole("button", { name: "Publicar", exact: true }).click();
    await adm.page.getByText("Publicada en el muro").waitFor();
    await adm.ctx.close();

    await page.reload();
    await page.locator("[data-fantasy-wall]").getByText(mine).waitFor();
    check("Dirección la revisa y sale en el muro con el apodo de su autor", true);
    const own = await openFold(page, "Las tuyas");
    await own.locator("li", { hasText: mine }).getByRole("button", { name: "Retirar" }).click();
    await page.getByText("Ya no la ve nadie").waitFor();
    await page.reload();
    check("su autor la retira cuando quiere y desaparece del muro", (await page.locator("[data-fantasy-wall]").getByText(mine).count()) === 0);
    await ctx.close();
  }
  {
    const { ctx, page } = await session(null);
    await page.goto(`${BASE}/fantasias`);
    await page.waitForURL(/\/entrar/, { timeout: 10000 }).catch(() => {});
    check("sin sesión no se lee el muro", page.url().includes("/entrar"), page.url());
    await page.goto(`${BASE}/`);
    check("la portada abierta no enseña ninguna fantasía", !/Arquitecto_39|LeoNocturno/.test((await page.content())));
    await ctx.close();
  }
  {
    const { ctx, page } = await session("temple");
    check("la cuenta de un club no ve a Morgan ni totales de la casa", (await page.locator("[data-morgan]").count()) === 0);
    await ctx.close();
  }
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
