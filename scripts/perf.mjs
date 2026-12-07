// Medición de velocidad, repetible. Compara contra los presupuestos de eval/perf.jsonl.
//
//   BASE_URL=http://localhost:3320 npm run perf            HTTP + navegador + presupuestos
//   BASE_URL=… npm run perf -- --http                      solo curl (sirve contra producción)
//   BASE_URL=… npm run perf -- --browser feed,afinidades   solo navegador y solo esas rutas (ids o trozos de ruta)
//   PERF_CSS=".pave{animation:none}" …                     inyecta CSS de prueba: cuánto cuesta un efecto
//   npm run perf -- --cold                                 arranque en frío de `next start` (build local)
//   … -- --json artifacts/perf.json                        guarda todos los números
//   … -- --no-budgets                                      mide sin comprobar presupuestos
//   … -- --runs 3                                          repite cada página y se queda con la mediana
//
// Condiciones del navegador: Chromium sin GPU, CPU ×4 más lenta (CDP) y red 4G simulada
// (150 ms de ida y vuelta, 1,6 Mbit/s de bajada), a 390×844 y a 1440×900. Los números sirven
// para comparar un cambio con otro en la misma máquina; no son los de un teléfono real.
//
// «En reposo» se mide sin frenar la CPU y con el tiempo de CPU de cada hilo que da la traza (no el de
// reloj): cuánto trabaja la página cuando nadie la toca. Es el número más estable de todos.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { HTTP_ONLY, ROUTES } from "./perf-routes.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const filter = args.find((a, i) => !a.startsWith("--") && !["--json", "--reps", "--runs"].includes(args[i - 1]));

/** El filtro admite varias rutas o ids separados por comas: `feed,afinidades`. */
const skipped = (t) => !!filter && !filter.split(",").some((f) => t.id === f || t.route === f || t.route?.includes(f));

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const REPS = Number(option("reps") ?? 5);
const RUNS = Number(option("runs") ?? 1);
const CPU = Number(process.env.PERF_CPU ?? 4);
// CSS de prueba que se inyecta en cada página: sirve para saber cuánto cuesta un efecto antes de tocar el código.
const EXTRA_CSS = process.env.PERF_CSS ?? "";
const NET = { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };
const onlyHttp = flag("http");
const onlyBrowser = flag("browser");
const cold = flag("cold");

const ALL_PROFILES = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
// PERF_PROFILES=mobile mide solo el móvil.
const PROFILES = Object.fromEntries(Object.entries(ALL_PROFILES).filter(([name]) => (process.env.PERF_PROFILES ?? "mobile,desktop").split(",").includes(name)));

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN;
};
/** Mediana campo a campo de varias mediciones de la misma página (los textos, de la primera). */
function medianOf(runs) {
  if (runs.length === 1) return runs[0];
  const out = {};
  for (const [key, first] of Object.entries(runs[0])) {
    if (typeof first === "number") out[key] = median(runs.map((r) => r[key]));
    else if (first && typeof first === "object" && !Array.isArray(first)) out[key] = medianOf(runs.map((r) => r[key]));
    else out[key] = first;
  }
  return out;
}
const ms = (n) => (Number.isFinite(n) ? `${Math.round(n)}` : "–");
const kb = (n) => (Number.isFinite(n) ? `${(n / 1024).toFixed(1)}` : "–");
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);

function table(title, head, rows) {
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  console.log(`\n${title}`);
  console.log(head.map((h, i) => (i === 0 ? pad(h, widths[i]) : lpad(h, widths[i]))).join("  "));
  for (const r of rows) console.log(r.map((c, i) => (i === 0 ? pad(c, widths[i]) : lpad(c, widths[i]))).join("  "));
}

/* ── HTTP con curl ───────────────────────────────────────────── */
const CURL_FMT = "%{http_code} %{time_pretransfer} %{time_starttransfer} %{time_total} %{size_download}";

function curl(url, cookie, extra = []) {
  const out = execFileSync(
    "curl",
    ["-s", "-o", "/dev/null", "--max-time", "60", "-w", CURL_FMT, ...(cookie ? ["-H", `Cookie: ${cookie}`] : []), ...extra, url],
    { encoding: "utf8" },
  );
  const [code, pre, start, total, size] = out.trim().split(" ").map(Number);
  // «Espera» = desde que la petición sale hasta el primer byte: sin DNS, TCP ni TLS.
  return { code, wait: (start - pre) * 1000, ttfb: start * 1000, total: total * 1000, size };
}

/** Entra con el acceso de demostración y devuelve la cabecera Cookie. */
function demoCookie(role) {
  const out = execFileSync(
    "curl",
    ["-s", "-o", "/dev/null", "-D", "-", "--max-time", "60", "-X", "POST", "-H", `Origin: ${BASE}`, "-d", `role=${role}`, `${BASE}/api/auth/demo`],
    { encoding: "utf8" },
  );
  const m = /^set-cookie:\s*(afr_session=[^;]+)/im.exec(out);
  if (!m) throw new Error(`El acceso de demostración (${role}) no devolvió sesión. ¿Servidor en simulación y BASE_URL con «localhost»?`);
  return `${m[1]}; afr_adult=1`;
}

function measureHttp() {
  const cookies = { anon: "afr_adult=1" };
  const rows = [];
  const results = [];
  const targets = [...HTTP_ONLY, ...ROUTES];
  for (const t of targets) {
    if (skipped(t)) continue;
    const cookie = t.gate ? "" : (cookies[t.role] ??= demoCookie(t.role));
    const first = curl(`${BASE}${t.route}`, cookie, ["--compressed"]);
    const warm = Array.from({ length: REPS }, () => curl(`${BASE}${t.route}`, cookie, ["--compressed"]));
    const raw = curl(`${BASE}${t.route}`, cookie);
    const r = {
      id: t.id, route: t.route, role: t.role, status: first.code,
      firstWaitMs: first.wait, warmWaitMs: median(warm.map((w) => w.wait)), warmTtfbMs: median(warm.map((w) => w.ttfb)),
      warmTotalMs: median(warm.map((w) => w.total)), wireBytes: first.size, htmlBytes: raw.size,
    };
    results.push(r);
    rows.push([t.id, t.route, r.status, ms(r.firstWaitMs), ms(r.warmWaitMs), ms(r.warmTtfbMs), kb(r.wireBytes), kb(r.htmlBytes)]);
  }
  table(
    `HTTP · ${BASE} · curl, 1 primera + ${REPS} repeticiones (mediana), ms y KB`,
    ["id", "ruta", "http", "1ª espera", "espera", "TTFB", "comprimido", "sin comprimir"],
    rows,
  );
  return results;
}

/* ── Arranque en frío ────────────────────────────────────────── */
const freePort = () =>
  new Promise((resolve) => {
    const s = createServer();
    s.listen(0, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

async function measureCold() {
  const runs = [];
  for (let i = 0; i < 3; i++) {
    const port = await freePort();
    const base = `http://localhost:${port}`;
    const t0 = performance.now();
    const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { stdio: "ignore", env: { ...process.env, PORT: String(port) } });
    try {
      let listening = NaN;
      for (let tries = 0; tries < 400 && !Number.isFinite(listening); tries++) {
        try {
          execFileSync("curl", ["-s", "-o", "/dev/null", "--max-time", "1", `${base}/manifest.webmanifest`], { stdio: "ignore" });
          listening = performance.now() - t0;
        } catch {
          await new Promise((r) => setTimeout(r, 25));
        }
      }
      const home = curl(`${base}/`, "afr_adult=1");
      const health = curl(`${base}/api/health`, "");
      const login = performance.now();
      const cookie = execFileSync("curl", ["-s", "-o", "/dev/null", "-D", "-", "-X", "POST", "-H", `Origin: ${base}`, "-d", "role=member", `${base}/api/auth/demo`], { encoding: "utf8" });
      const session = /^set-cookie:\s*(afr_session=[^;]+)/im.exec(cookie)?.[1];
      const loginMs = performance.now() - login;
      const feed = curl(`${base}/feed`, `${session}; afr_adult=1`);
      runs.push({ listeningMs: listening, homeMs: home.total, healthMs: health.total, loginMs, feedMs: feed.total, feedStatus: feed.code });
    } finally {
      child.kill("SIGTERM");
      await new Promise((r) => child.once("exit", r));
    }
  }
  table(
    "Arranque en frío · `next start` nuevo en cada vuelta, primera petición de cada tipo, ms",
    ["vuelta", "escucha", "1ª portada", "1ª /api/health", "acceso demo", "1ª /feed"],
    runs.map((r, i) => [i + 1, ms(r.listeningMs), ms(r.homeMs), ms(r.healthMs), ms(r.loginMs), ms(r.feedMs)]),
  );
  const med = Object.fromEntries(["listeningMs", "homeMs", "healthMs", "loginMs", "feedMs"].map((k) => [k, median(runs.map((r) => r[k]))]));
  console.log(`mediana: escucha ${ms(med.listeningMs)} · portada ${ms(med.homeMs)} · salud ${ms(med.healthMs)} · acceso ${ms(med.loginMs)} · feed ${ms(med.feedMs)}`);
  return { runs, median: med };
}

/* ── Navegador ───────────────────────────────────────────────── */
/** Observadores que se instalan antes de que cargue la página. */
function installObservers() {
  const w = window;
  w.__perf = { lcp: 0, lcpEl: "", cls: 0, fcp: 0, long: [], events: [] };
  const on = (type, cb, extra = {}) => {
    try {
      new PerformanceObserver((list) => list.getEntries().forEach(cb)).observe({ type, buffered: true, ...extra });
    } catch {
      /* tipo no soportado */
    }
  };
  on("largest-contentful-paint", (e) => {
    w.__perf.lcp = e.startTime;
    w.__perf.lcpEl = e.element ? `${e.element.tagName.toLowerCase()}${e.element.className && typeof e.element.className === "string" ? `.${e.element.className.split(" ")[0]}` : ""}` : (e.url ?? "");
  });
  on("layout-shift", (e) => {
    if (!e.hadRecentInput) w.__perf.cls += e.value;
  });
  on("paint", (e) => {
    if (e.name === "first-contentful-paint") w.__perf.fcp = e.startTime;
  });
  on("longtask", (e) => w.__perf.long.push(e.duration));
  on("event", (e) => e.interactionId && w.__perf.events.push({ name: e.name, duration: e.duration, start: e.startTime }), { durationThreshold: 16 });
}

/** Cuenta fotogramas del hilo principal durante `ms` milisegundos. */
function countFrames(durationMs) {
  return new Promise((resolve) => {
    const stamps = [];
    const t0 = performance.now();
    const tick = (t) => {
      stamps.push(t);
      if (t - t0 < durationMs) requestAnimationFrame(tick);
      else {
        const gaps = stamps.slice(1).map((s, i) => s - stamps[i]).sort((a, b) => a - b);
        const elapsed = stamps[stamps.length - 1] - stamps[0];
        resolve({
          fps: gaps.length ? (gaps.length * 1000) / elapsed : 0,
          p95: gaps.length ? gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * 0.95))] : 0,
          worst: gaps.length ? gaps[gaps.length - 1] : 0,
          slow: gaps.filter((g) => g > 50).length,
          scrolled: window.scrollY,
        });
      }
    };
    requestAnimationFrame(tick);
  });
}

const PAINT_EVENTS = new Set(["Paint", "PrePaint", "Layerize", "Commit", "UpdateLayerTree", "CompositeLayers", "PaintImage"]);
const RASTER_EVENTS = new Set(["RasterTask", "ImageDecodeTask", "Decode Image", "GPUTask"]);

/** Traza de `fn`: tiempo del hilo principal por tipo y fotogramas que dibujó el compositor. */
async function traced(cdp, fn) {
  const events = [];
  const onData = (d) => events.push(...d.value);
  cdp.on("Tracing.dataCollected", onData);
  const before = await metrics(cdp);
  await cdp.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "cc", "benchmark"] } });
  const t0 = performance.now();
  const value = await fn();
  const elapsed = performance.now() - t0;
  const done = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
  await cdp.send("Tracing.end");
  await done;
  cdp.off("Tracing.dataCollected", onData);
  const after = await metrics(cdp);
  let paint = 0;
  let raster = 0;
  let frames = 0;
  // Tiempo de CPU (no de reloj) por fase del hilo principal y de la trama: no lo infla que la máquina esté ocupada.
  const cpu = { style: 0, layout: 0, paint: 0, layers: 0, raster: 0 };
  let mainFrames = 0;
  for (const e of events) {
    if (e.ph === "X" && PAINT_EVENTS.has(e.name)) paint += e.dur ?? 0;
    else if (e.ph === "X" && RASTER_EVENTS.has(e.name)) raster += e.dur ?? 0;
    else if (e.name === "DrawFrame") frames++;
    if (e.ph !== "X") continue;
    const t = (e.tdur ?? e.dur ?? 0) / 1000;
    if (e.name === "UpdateLayoutTree") {
      cpu.style += t;
      mainFrames++;
    } else if (e.name === "Layout") cpu.layout += t;
    else if (e.name === "Paint" || e.name === "PrePaint") cpu.paint += t;
    else if (e.name === "Layerize" || e.name === "Commit") cpu.layers += t;
    else if (e.name === "RasterTask") cpu.raster += t;
  }
  const k = 1000 / elapsed; // todo se expresa en ms por segundo de reloj
  return {
    value, elapsedMs: elapsed,
    cpu: { style: cpu.style * k, layout: cpu.layout * k, paint: cpu.paint * k, layers: cpu.layers * k, raster: cpu.raster * k, main: (cpu.style + cpu.layout + cpu.paint + cpu.layers) * k },
    mainFramesPerS: mainFrames * k,
    scriptMsPerS: (after.ScriptDuration - before.ScriptDuration) * 1000 * k,
    styleMsPerS: (after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000 * k,
    layoutMsPerS: (after.LayoutDuration - before.LayoutDuration) * 1000 * k,
    taskMsPerS: (after.TaskDuration - before.TaskDuration) * 1000 * k,
    paintMsPerS: (paint / 1000) * k,
    rasterMsPerS: (raster / 1000) * k,
    drawnFps: frames * k,
  };
}

async function metrics(cdp) {
  const { metrics: list } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(list.map((m) => [m.name, m.value]));
}

async function measurePage(browser, profileName, t, sessionCookies) {
  const profile = PROFILES[profileName];
  const ctx = await browser.newContext({ ...profile });
  const cookies = [...(t.gate ? [] : [{ name: "afr_adult", value: "1", url: BASE }]), ...(sessionCookies[t.role] ?? [])];
  if (cookies.length) await ctx.addCookies(cookies);
  await ctx.addInitScript(installObservers);
  if (EXTRA_CSS) {
    await ctx.addInitScript((css) => {
      addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: css })));
    }, EXTRA_CSS);
  }
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Performance.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, ...NET });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });

  const types = new Map();
  const bytes = { Script: 0, Stylesheet: 0, Font: 0, Image: 0, Media: 0, Document: 0, Other: 0 };
  const requests = { n: 0 };
  cdp.on("Network.responseReceived", (e) => types.set(e.requestId, e.type));
  cdp.on("Network.loadingFinished", (e) => {
    const type = types.get(e.requestId) ?? "Other";
    bytes[type in bytes ? type : "Other"] += e.encodedDataLength;
    requests.n++;
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const res = await page.goto(`${BASE}${t.route}`, { waitUntil: "load", timeout: 90_000 });
  // Deja que termine lo que la página pide tras `load` (fuentes, precargas, vídeo de la portada).
  await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => {});
  await page.waitForTimeout(1200);

  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0];
    return { ttfb: n.responseStart, dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, ...window.__perf, tbt: window.__perf.long.reduce((s, d) => s + Math.max(0, d - 50), 0), longTasks: window.__perf.long.length };
  });
  const loaded = { ...bytes };
  const out = {
    id: t.id, route: t.route, role: t.role, profile: profileName, status: res?.status() ?? 0, errors,
    ttfbMs: nav.ttfb, fcpMs: nav.fcp, lcpMs: nav.lcp, lcpElement: nav.lcpEl, cls: nav.cls, tbtMs: nav.tbt, longTasks: nav.longTasks,
    domContentLoadedMs: nav.dcl, loadMs: nav.load,
    jsBytes: loaded.Script, cssBytes: loaded.Stylesheet, fontBytes: loaded.Font, imageBytes: loaded.Image, mediaBytes: loaded.Media, htmlBytes: loaded.Document, requests: requests.n,
  };

  // En reposo: lo que cuestan las animaciones sin que nadie toque nada. Sin frenar la CPU y en tiempo de CPU.
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await page.waitForTimeout(300);
  const idle = await traced(cdp, () => page.waitForTimeout(3000));
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  out.idle = { main: idle.cpu.main, style: idle.cpu.style, paint: idle.cpu.paint, layers: idle.cpu.layers, raster: idle.cpu.raster, mainFrames: idle.mainFramesPerS, drawnFps: idle.drawnFps };

  if (t.scroll) {
    const height = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    const distance = Math.max(0, Math.min(height, 5200));
    const x = Math.round(profile.viewport.width / 2);
    const y = Math.round(profile.viewport.height * 0.55);
    const sc = await traced(cdp, async () => {
      const counting = page.evaluate(countFrames, 3200);
      // Gesto real de desplazamiento (lo mueve el compositor), no `scrollTo` desde JavaScript.
      const gesture = cdp
        .send("Input.synthesizeScrollGesture", { x, y, yDistance: -distance, speed: Math.max(800, Math.round(distance / 2.6)), gestureSourceType: profile.hasTouch ? "touch" : "mouse" })
        .catch(() => page.mouse.wheel(0, distance));
      const frames = await counting;
      await gesture;
      return frames;
    });
    out.scroll = {
      px: sc.value.scrolled, fps: sc.value.fps, p95FrameMs: sc.value.p95, worstFrameMs: sc.value.worst, slowFrames: sc.value.slow,
      style: sc.styleMsPerS, layout: sc.layoutMsPerS, paint: sc.paintMsPerS, raster: sc.rasterMsPerS, script: sc.scriptMsPerS, task: sc.taskMsPerS, drawnFps: sc.drawnFps,
    };
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
  }

  // Interacción (aproximación a INP): abrir el primer pliegue de la página.
  const fold = page.locator("main details > summary").first();
  if (!t.gate && (await fold.count())) {
    await page.evaluate(() => (window.__perf.events = []));
    await fold.scrollIntoViewIfNeeded().catch(() => {});
    await (profile.hasTouch ? fold.tap() : fold.click()).catch(() => {});
    await page.waitForTimeout(700);
    const ev = await page.evaluate(() => window.__perf.events);
    out.interactionMs = ev.length ? Math.max(...ev.map((e) => e.duration)) : 0;
  }
  await ctx.close();
  return out;
}

/** Navegación por la barra inferior: cuánto tarda en reaccionar la pantalla y cuánto en estar la página nueva. */
async function measureNavigation(browser, profileName, sessionCookies) {
  const profile = PROFILES[profileName];
  const ctx = await browser.newContext({ ...profile });
  await ctx.addCookies([{ name: "afr_adult", value: "1", url: BASE }, ...sessionCookies.member]);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, ...NET });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  await page.goto(`${BASE}/feed`, { waitUntil: "load", timeout: 90_000 });
  await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const hops = [];
  for (const href of ["/explorar", "/llamas", "/mensajes", "/feed"]) {
    const link = page.locator(`nav[aria-label="Navegación principal"] a[href="${href}"]`);
    await page.evaluate(() => {
      const main = document.querySelector("main");
      window.__nav = { t0: 0, first: 0 };
      const mo = new MutationObserver(() => {
        if (window.__nav.t0 && !window.__nav.first) {
          window.__nav.first = performance.now();
          mo.disconnect();
        }
      });
      mo.observe(main, { childList: true, subtree: true, characterData: true });
      addEventListener("pointerdown", () => (window.__nav.t0 = performance.now()), { capture: true, once: true });
    });
    const t0 = performance.now();
    await (profile.hasTouch ? link.tap() : link.click());
    await page.waitForURL(`**${href}`, { timeout: 30_000 });
    // La página nueva está cuando su <h1> ya no es un esqueleto.
    await page.waitForFunction(() => !!document.querySelector("main h1") && !document.querySelector("main [data-skeleton]"), null, { timeout: 30_000 }).catch(() => {});
    const complete = performance.now() - t0;
    const inPage = await page.evaluate(() => window.__nav);
    hops.push({ to: href, responseMs: inPage.first && inPage.t0 ? inPage.first - inPage.t0 : NaN, completeMs: complete });
    await page.waitForTimeout(900);
  }
  await ctx.close();
  return { profile: profileName, hops };
}

async function measureBrowser() {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const browser = await chromium.launch();
  // Una sesión por rol, compartida por todas las mediciones.
  const sessionCookies = {};
  for (const role of ["member", "professional"]) {
    const ctx = await browser.newContext();
    const r = await ctx.request.post(`${BASE}/api/auth/demo`, { form: { role }, headers: { origin: BASE }, maxRedirects: 0 });
    if (r.status() !== 303) throw new Error(`Acceso de demostración (${role}): HTTP ${r.status()}`);
    sessionCookies[role] = (await ctx.cookies()).filter((c) => c.name === "afr_session").map(({ name, value }) => ({ name, value, url: BASE }));
    await ctx.close();
  }
  const pages = [];
  for (const profileName of Object.keys(PROFILES)) {
    for (const t of ROUTES) {
      if (skipped(t)) continue;
      const runs = [];
      for (let i = 0; i < RUNS; i++) runs.push(await measurePage(browser, profileName, t, sessionCookies));
      const r = medianOf(runs);
      r.errors = runs.flatMap((x) => x.errors);
      pages.push(r);
      console.log(`  · ${profileName} ${t.id}: LCP ${ms(r.lcpMs)} ms, CLS ${r.cls.toFixed(3)}, JS ${kb(r.jsBytes)} KB${r.scroll ? `, scroll ${r.scroll.fps.toFixed(0)} fps` : ""}${r.errors.length ? `  ERRORES: ${r.errors.join(" | ")}` : ""}`);
    }
  }
  const navigation = [];
  if (!filter) for (const profileName of Object.keys(PROFILES)) navigation.push(await measureNavigation(browser, profileName, sessionCookies));
  await browser.close();

  for (const profileName of Object.keys(PROFILES)) {
    const rows = pages.filter((p) => p.profile === profileName);
    table(
      `Carga · ${profileName} ${PROFILES[profileName].viewport.width}×${PROFILES[profileName].viewport.height} · CPU ×${CPU}, 4G simulada · ms y KB transferidos`,
      ["id", "TTFB", "FCP", "LCP", "CLS", "TBT", "tareas largas", "JS", "CSS", "fuentes", "HTML", "peticiones", "toque"],
      rows.map((p) => [p.id, ms(p.ttfbMs), ms(p.fcpMs), ms(p.lcpMs), p.cls.toFixed(3), ms(p.tbtMs), p.longTasks, kb(p.jsBytes), kb(p.cssBytes), kb(p.fontBytes), kb(p.htmlBytes), p.requests, p.interactionMs === undefined ? "–" : ms(p.interactionMs)]),
    );
    table(
      `En reposo · ${profileName} · ms de CPU por segundo sin frenar (hilo principal = estilo + pintado + capas; raster aparte) · En scroll · CPU ×${CPU}`,
      ["id", "hilo principal", "estilo", "pintado", "capas", "raster", "tramas/s", "| scroll fps", "p95 ms", ">50 ms", "dibujados/s"],
      rows.map((p) => [
        p.id, ms(p.idle.main), ms(p.idle.style), ms(p.idle.paint), ms(p.idle.layers), ms(p.idle.raster), ms(p.idle.mainFrames),
        p.scroll ? `| ${p.scroll.fps.toFixed(0)}` : "| –", p.scroll ? ms(p.scroll.p95FrameMs) : "–", p.scroll ? ms(p.scroll.slowFrames) : "–", p.scroll ? p.scroll.drawnFps.toFixed(0) : "–",
      ]),
    );
  }
  for (const n of navigation) {
    table(
      `Barra inferior · ${n.profile} · ms desde el toque`,
      ["destino", "primera respuesta", "página completa"],
      n.hops.map((h) => [h.to, ms(h.responseMs), ms(h.completeMs)]),
    );
  }
  return { pages, navigation };
}

/* ── Presupuestos ────────────────────────────────────────────── */
function checkBudgets(http, browser) {
  const lines = readFileSync(new URL("../eval/perf.jsonl", import.meta.url), "utf8").split("\n").filter((l) => l.trim());
  const failures = [];
  const rows = [];
  for (const line of lines) {
    const b = JSON.parse(line);
    if (skipped(b)) continue;
    const h = http?.find((x) => x.id === b.id);
    const p = browser?.pages.find((x) => x.id === b.id && x.profile === (b.profile ?? "mobile"));
    const checks = [
      ["ttfb_warm_ms", h?.warmWaitMs, ms],
      ["html_kb", h ? h.htmlBytes / 1024 : undefined, (v) => v.toFixed(1)],
      ["lcp_ms", p?.lcpMs, ms],
      ["cls", p?.cls, (v) => v.toFixed(3)],
      ["js_kb", p ? p.jsBytes / 1024 : undefined, (v) => v.toFixed(1)],
      ["tbt_ms", p?.tbtMs, ms],
      ["idle_main_ms", p?.idle?.main, ms],
    ];
    for (const [key, value, fmt] of checks) {
      if (b[key] === undefined || value === undefined) continue;
      const ok = value <= b[key];
      rows.push([b.id, b.profile ?? "mobile", key, fmt(value), b[key], ok ? "ok" : "SUPERADO"]);
      if (!ok) failures.push(`${b.id} · ${key}: ${fmt(value)} > ${b[key]}`);
    }
  }
  table("Presupuestos · eval/perf.jsonl", ["id", "perfil", "métrica", "medido", "tope", ""], rows);
  return failures;
}

/* ── Programa ────────────────────────────────────────────────── */
const report = { base: BASE, at: new Date().toISOString(), cpuThrottle: CPU, network: NET };
if (cold) {
  report.cold = await measureCold();
} else {
  if (!onlyBrowser) report.http = measureHttp();
  if (!onlyHttp) report.browser = await measureBrowser();
}
const json = option("json");
if (json) {
  mkdirSync(path.dirname(path.resolve(json)), { recursive: true });
  writeFileSync(json, JSON.stringify(report, null, 2));
  console.log(`\nNúmeros guardados en ${json}`);
} else if (!cold) {
  const dir = mkdtempSync(path.join(tmpdir(), "afroditas-perf-"));
  writeFileSync(path.join(dir, "perf.json"), JSON.stringify(report, null, 2));
  console.log(`\nNúmeros guardados en ${path.join(dir, "perf.json")}`);
}
if (!cold && !flag("no-budgets")) {
  const failures = checkBudgets(report.http, report.browser);
  if (failures.length) {
    console.error(`\nPRESUPUESTOS SUPERADOS:\n${failures.join("\n")}`);
    process.exit(1);
  }
  console.log("\nTodos los presupuestos medidos se cumplen.");
}
