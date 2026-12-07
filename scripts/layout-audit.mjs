// Auditoría de maquetación: mide, no opina. Recorre cada pantalla con cada rol y en cada tamaño y comprueba
// desbordes, solapes, contenido tapado por barras fijas, simetría, objetivos táctiles, texto recortado y área segura.
//
// Uso:  BASE_URL=http://localhost:3310 node scripts/layout-audit.mjs [opciones]
//   --role=member        solo ese rol (anon, member, professional, admin)
//   --route=/llamas      solo las rutas que contengan ese texto
//   --vp=390x844,360x740 solo esos tamaños (ver VIEWPORTS en layout-rules.mjs)
//   --rule=overlap       solo esa regla
//   --shots              guarda capturas de pantalla (no fullPage) arriba, en medio y abajo, a 390×844 y 360×740
//   --html=archivo.html  en vez de recorrer la app, mide ese trozo de HTML (el <main> de una pantalla a la que la
//                        demostración no llega, como /bienvenida) con la hoja de estilos del servidor
//   --quiet              no imprime cada pantalla recorrida
// Sale con código 1 si hay hallazgos. Deja el detalle en artifacts/layout-audit.json.
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { EXTRA_AUDIT_ROUTES, INTENTIONAL, MODALS, ROLES, RULES, VIEWPORTS, screenshotRoutes } from "./layout-rules.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.env.OUT_DIR ?? "artifacts";
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const flag = (name) => process.argv.includes(`--${name}`);
const only = { role: arg("role"), route: arg("route"), vp: arg("vp")?.split(","), rule: arg("rule") };
const SHOTS = flag("shots");
const HTML = arg("html");
const QUIET = flag("quiet");
const SHOT_VIEWPORTS = ["390x844", "360x740"];
// Las mismas pantallas que recorren las capturas: una ruta nueva en `screenshots.mjs` entra sola en la auditoría.
const ROUTES = await screenshotRoutes();

/* ───────────────────────── Medición dentro de la página ───────────────────────── */
/* Todo lo que sigue se ejecuta en el navegador: no puede usar nada de fuera de la función. */
function measure({ touch, intentional, state }) {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const out = [];
  const TOL = 1;

  const desc = (el) => {
    const cls = (el.getAttribute("class") || "").split(/\s+/).filter((c) => c && !c.startsWith("!") && !c.includes("[")).slice(0, 3).join(".");
    const txt = (el.getAttribute("aria-label") || el.innerText || el.getAttribute("placeholder") || "").replace(/\s+/g, " ").trim().slice(0, 34);
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${cls ? `.${cls}` : ""}${txt ? ` «${txt}»` : ""}`;
  };
  const isIntentional = (rule, sub, el, other) =>
    intentional.some((x) => {
      if (x.rule !== rule || (x.sub && x.sub !== sub)) return false;
      const m = (node, sel) => !sel || sel === "*" || node?.matches?.(sel) || !!node?.closest?.(sel);
      if (!x.other) return m(el, x.el);
      return (m(el, x.el) && m(other, x.other)) || (m(other, x.el) && m(el, x.other));
    });
  const add = (rule, sub, el, msg, other) => {
    if (isIntentional(rule, sub, el, other)) return;
    out.push({ rule, sub, el: desc(el), other: other ? desc(other) : undefined, msg });
  };

  const styleCache = new WeakMap();
  const cs = (el) => {
    let s = styleCache.get(el);
    if (!s) styleCache.set(el, (s = getComputedStyle(el)));
    return s;
  };
  const rectOf = (el) => el.getBoundingClientRect();
  const shown = (el) => {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true })) return false;
    // Texto solo para lectores de pantalla (recortado con `clip`): no ocupa sitio a la vista.
    if (cs(el).clip !== "auto" && cs(el).position !== "static") return false;
    const r = rectOf(el);
    return r.width > 1.5 && r.height > 1.5;
  };

  // Capa: el antepasado fijo o pegajoso más cercano. Lo que vive en capas distintas se cruza al hacer scroll; eso lo mira `covered`.
  const layerCache = new WeakMap();
  const layerOf = (el) => {
    if (layerCache.has(el)) return layerCache.get(el);
    let l = null;
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const p = cs(n).position;
      if (p === "fixed" || p === "sticky") {
        l = n;
        break;
      }
    }
    layerCache.set(el, l);
    return l;
  };

  // Recorte heredado: la caja visible que dejan los antepasados con overflow distinto de `visible`.
  const INF = { left: -1e6, top: -1e6, right: 1e6, bottom: 1e6 };
  const clipCache = new WeakMap();
  const clipFor = (el) => {
    const p = el.parentElement;
    if (!p || p === document.documentElement || cs(el).position === "fixed") return INF;
    if (clipCache.has(p)) return clipCache.get(p);
    let c = clipFor(p);
    const s = cs(p);
    if (s.overflowX !== "visible" || s.overflowY !== "visible") {
      const r = rectOf(p);
      c = {
        left: s.overflowX !== "visible" ? Math.max(c.left, r.left) : c.left,
        right: s.overflowX !== "visible" ? Math.min(c.right, r.right) : c.right,
        top: s.overflowY !== "visible" ? Math.max(c.top, r.top) : c.top,
        bottom: s.overflowY !== "visible" ? Math.min(c.bottom, r.bottom) : c.bottom,
      };
    }
    clipCache.set(p, c);
    return c;
  };
  const clip = (r, c) => {
    const o = { left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) };
    return o.right - o.left > 1 && o.bottom - o.top > 1 ? o : null;
  };
  const inter = (a, b) => ({ w: Math.min(a.right, b.right) - Math.max(a.left, b.left), h: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) });

  // Caja de bloque más cercana: el texto de una línea se mide dentro de ella (el interlineado ajustado no cuenta como solape).
  const blockOf = (el) => {
    let n = el;
    while (n && n !== document.body && (cs(n).display === "inline" || cs(n).display === "contents")) n = n.parentElement;
    return n || document.body;
  };
  const textRects = (el) => {
    const rects = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) rects.push(r);
    }
    return rects;
  };

  const CONTROL = 'a[href], button, input:not([type="hidden"]), textarea, select, summary, [role="switch"], [role="button"]';
  // Con un diálogo abierto, la página de detrás queda tapada a propósito: solo se mide lo de dentro.
  const modal = document.querySelector("dialog[open]");
  const root = modal ?? document.body;
  // Telón de fondo: lo que se pinta detrás del contenido con z-index negativo (el escenario de la portada).
  const backdropCache = new WeakMap();
  const isBackdrop = (el) => {
    if (backdropCache.has(el)) return backdropCache.get(el);
    let b = false;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (Number(cs(n).zIndex) < 0) {
        b = true;
        break;
      }
    }
    backdropCache.set(el, b);
    return b;
  };
  const items = [];
  for (const el of root.querySelectorAll("*")) {
    if (!(el instanceof HTMLElement) || el.closest("dialog:not([open])")) continue;
    const control = el.matches(CONTROL);
    const picture = el.matches('img, [role="img"]');
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
    if (!control && !picture && !hasText) continue;
    if (!shown(el)) continue;
    let c = clipFor(el);
    const own = cs(el);
    // El texto recortado por su propia caja (truncate, line-clamp) solo ocupa lo que se ve.
    if (!control && !picture && (own.overflowX !== "visible" || own.overflowY !== "visible") && own.display !== "inline") {
      const r = rectOf(el);
      c = { left: own.overflowX !== "visible" ? Math.max(c.left, r.left) : c.left, right: own.overflowX !== "visible" ? Math.min(c.right, r.right) : c.right, top: own.overflowY !== "visible" ? Math.max(c.top, r.top) : c.top, bottom: own.overflowY !== "visible" ? Math.min(c.bottom, r.bottom) : c.bottom };
    }
    const inline = own.display === "inline";
    const block = blockOf(el);
    let rects;
    if (control || picture) rects = [clip(rectOf(el), c)];
    else {
      const b = rectOf(block);
      rects = textRects(el).map((r) => clip({ left: r.left, right: r.right, top: Math.max(r.top, b.top), bottom: Math.min(r.bottom, b.bottom) }, c));
    }
    rects = rects.filter(Boolean);
    if (rects.length === 0) continue;
    items.push({ el, rects, control, picture, hasText, inline, block, layer: layerOf(el), clipBox: c });
  }

  const header = document.querySelector("body header");
  const headerFixed = header && ["sticky", "fixed"].includes(cs(header).position) ? header : null;
  const dock = document.querySelector(".ld-dock");
  const main = document.querySelector("main");

  /* ── overflow-x ── */
  const docOver = document.documentElement.scrollWidth - vw;
  if (docOver > TOL) add("overflow-x", "document", document.body, `el documento mide ${docOver}px más que la pantalla`);
  for (const it of items) {
    for (const r of it.rects) {
      if (r.right > vw + TOL || r.left < -TOL) {
        add("overflow-x", "element", it.el, `se sale de la pantalla (${Math.round(r.left)}…${Math.round(r.right)} de ${vw})`);
        break;
      }
    }
  }
  // Cajas con fondo o borde (tarjetas, pliegues, campos) que se salen aunque su texto quepa.
  for (const el of document.querySelectorAll(".ld-card, .ld-fold, .ld-field, .ld-btn, .ld-chip, .ld-safe, .ld-xp, .ld-dock")) {
    if (!shown(el)) continue;
    const r = clip(rectOf(el), clipFor(el));
    if (r && (r.right > vw + TOL || r.left < -TOL)) add("overflow-x", "box", el, `la caja se sale de la pantalla (${Math.round(r.left)}…${Math.round(r.right)} de ${vw})`);
  }

  if (modal) {
    const r = rectOf(modal);
    if (r.left < -TOL || r.right > vw + TOL || r.top < -TOL || r.bottom > vh + TOL) add("overflow-x", "modal", modal, `el diálogo se sale de la pantalla (${Math.round(r.left)}…${Math.round(r.right)} × ${Math.round(r.top)}…${Math.round(r.bottom)} de ${vw}×${vh})`);
    const body = modal.firstElementChild;
    if (body && body.scrollWidth > body.clientWidth + TOL) add("overflow-x", "modal", body, `el contenido del diálogo mide ${body.scrollWidth - body.clientWidth}px más que el diálogo`);
  }

  /* ── overlap ── */
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      if (a.layer !== b.layer) continue;
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (a.inline && b.inline && a.block === b.block) continue;
      if (isBackdrop(a.el) !== isBackdrop(b.el)) continue;
      let hit = null;
      for (const ra of a.rects) {
        for (const rb of b.rects) {
          const x = inter(ra, rb);
          if (x.w > 2 && x.h > 2) hit = x;
        }
      }
      if (hit) add("overlap", "pair", a.el, `se montan ${Math.round(hit.w)}×${Math.round(hit.h)} px`, b.el);
    }
  }

  /* ── covered ── */
  if (headerFixed && state.scroll === "top" && !modal) {
    const h = rectOf(headerFixed);
    for (const it of items) {
      if (it.layer === headerFixed || it.layer) continue;
      if (it.rects.some((r) => inter(r, h).w > 2 && inter(r, h).h > 2)) add("covered", "header", it.el, "queda bajo la cabecera fija con el scroll arriba");
    }
  }
  if (state.scroll === "bottom" && !modal) {
    // Barras fijas o pegajosas ancladas abajo: la barra flotante y, en el chat, el campo de mensaje.
    const bars = [];
    if (dock && shown(dock)) bars.push(dock);
    for (const el of document.querySelectorAll("main *")) {
      const s = cs(el);
      if ((s.position === "sticky" || s.position === "fixed") && s.bottom !== "auto" && shown(el)) bars.push(el);
    }
    for (const bar of bars) {
      const b = rectOf(bar);
      const zone = { left: b.left, right: b.right, top: b.top - 8, bottom: b.bottom };
      for (const it of items) {
        if (it.layer === bar || bar.contains(it.el)) continue;
        // Una barra pegajosa puede vivir dentro de otra capa; solo importa lo que no viaja con ella.
        if (it.rects.some((r) => inter(r, zone).w > 2 && inter(r, zone).h > 2)) {
          add("covered", bar === dock ? "dock" : "sticky-bar", it.el, `con el scroll al final queda bajo ${bar === dock ? "la barra inferior" : "una barra pegada abajo"} o a menos de 8 px`, bar);
        }
      }
    }
    for (let i = 0; i < bars.length; i++) {
      for (let j = i + 1; j < bars.length; j++) {
        const x = inter(rectOf(bars[i]), rectOf(bars[j]));
        if (!bars[i].contains(bars[j]) && !bars[j].contains(bars[i]) && x.w > 2 && x.h > 2) add("covered", "bars", bars[i], `dos barras fijas se montan ${Math.round(x.h)} px`, bars[j]);
      }
    }
  }
  // Lo que queda fuera de una caja que desliza en horizontal: obliga a deslizar de lado para verlo.
  // Las tiras hechas para eso (pestañas, historias) llevan `data-scroll-strip` y se miran aparte, justo debajo.
  const scrollerOf = (el) => {
    for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
      const s = cs(n);
      if ((s.overflowX === "auto" || s.overflowX === "scroll") && n.scrollWidth > n.clientWidth + TOL) return n;
      if (s.position === "fixed") return null;
    }
    return null;
  };
  if (state.scroll !== "bottom") {
    const seen = new Set();
    for (const it of items) {
      if (it.picture && !it.control) continue;
      const sc = scrollerOf(it.el);
      if (!sc || seen.has(sc)) continue;
      const r = rectOf(it.el);
      const b = rectOf(sc);
      if (r.right > b.right + 2 || r.left < b.left - 2) {
        seen.add(sc);
        add("covered", "scroll-x", sc, `hay que deslizar en horizontal para ver «${(it.el.innerText || it.el.getAttribute("aria-label") || "").trim().slice(0, 24)}» (la caja mide ${sc.clientWidth}px y su contenido ${sc.scrollWidth}px)`);
      }
    }
  }
  if (state.scroll === "top") {
    // Pestaña o filtro activo dentro de una tira con scroll horizontal: tiene que verse sin deslizar.
    for (const el of document.querySelectorAll('[aria-current]:not([aria-current="false"])')) {
      if (!shown(el)) continue;
      const r = rectOf(el);
      const c = clipFor(el);
      if (r.left < c.left - TOL || r.right > c.right + TOL) add("covered", "current-hidden", el, "el elemento activo queda fuera de la tira deslizable: hay que deslizar para verlo");
    }
  }

  /* ── symmetry ── */
  if (main) {
    const r = rectOf(main);
    const s = cs(main);
    const left = r.left;
    const right = vw - r.right;
    if (Math.abs(left - right) > TOL) add("symmetry", "main-margins", main, `margen izquierdo ${left.toFixed(1)} ≠ derecho ${right.toFixed(1)}`);
    const pl = parseFloat(s.paddingLeft);
    const pr = parseFloat(s.paddingRight);
    if (Math.abs(pl - pr) > TOL) add("symmetry", "main-padding", main, `relleno izquierdo ${pl} ≠ derecho ${pr}`);
    if (headerFixed) {
      const inner = headerFixed.firstElementChild;
      if (inner) {
        const hr = rectOf(inner);
        const hs = cs(inner);
        const hl = hr.left + parseFloat(hs.paddingLeft);
        const hrr = hr.right - parseFloat(hs.paddingRight);
        if (Math.abs(hl - (r.left + pl)) > TOL || Math.abs(hrr - (r.right - pr)) > TOL) add("symmetry", "header-grid", headerFixed, `la cabecera (${hl.toFixed(1)}…${hrr.toFixed(1)}) no comparte rejilla con el contenido (${(r.left + pl).toFixed(1)}…${(r.right - pr).toFixed(1)})`);
      }
    }
  }
  if (modal) {
    const r = rectOf(modal);
    if (Math.abs(r.left - (vw - r.right)) > TOL) add("symmetry", "centered", modal, `el diálogo no está centrado: izquierda ${r.left.toFixed(1)} ≠ derecha ${(vw - r.right).toFixed(1)}`);
  }
  if (dock && shown(dock)) {
    const r = rectOf(dock);
    if (Math.abs((r.left + r.right) / 2 - vw / 2) > TOL) add("symmetry", "centered", dock, `la barra inferior no está centrada (${((r.left + r.right) / 2).toFixed(1)} de ${vw / 2})`);
  }
  for (const el of document.querySelectorAll('[class*="mx-auto"]')) {
    if (!shown(el) || !el.parentElement) continue;
    const pr = rectOf(el.parentElement);
    const ps = cs(el.parentElement);
    const r = rectOf(el);
    const l = r.left - (pr.left + parseFloat(ps.paddingLeft));
    const rr = pr.right - parseFloat(ps.paddingRight) - r.right;
    if (Math.abs(l - rr) > TOL) add("symmetry", "centered", el, `centrado con mx-auto pero izquierda ${l.toFixed(1)} ≠ derecha ${rr.toFixed(1)}`);
  }
  for (const it of items) {
    if (it.control || it.picture || it.inline) continue;
    const s = cs(it.el);
    if (s.textAlign !== "center" || s.display.includes("flex") || s.display.includes("grid")) continue;
    const r = rectOf(it.el);
    const cl = r.left + parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth);
    const cr = r.right - parseFloat(s.paddingRight) - parseFloat(s.borderRightWidth);
    if (it.el.scrollWidth > it.el.clientWidth + 1) continue;
    // Línea a línea: el centro del texto coincide con el de su caja.
    const lines = new Map();
    for (const n of it.el.childNodes) {
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const q of n.nodeType === 3 ? range.getClientRects() : n.nodeType === 1 && cs(n).display.startsWith("inline") ? n.getClientRects() : []) {
        if (q.width < 1) continue;
        const k = Math.round((q.top + q.bottom) / 2 / 4);
        const cur = lines.get(k) ?? { l: 1e6, r: -1e6 };
        lines.set(k, { l: Math.min(cur.l, q.left), r: Math.max(cur.r, q.right) });
      }
    }
    for (const ln of lines.values()) {
      const off = (ln.l + ln.r) / 2 - (cl + cr) / 2;
      // El espacio final de una línea partida descentra medio espacio; más de 3 px ya es otra cosa.
      if (Math.abs(off) > 3) {
        add("symmetry", "centered", it.el, `texto centrado que se desvía ${off.toFixed(1)} px`);
        break;
      }
    }
  }

  const kind = (el) => {
    if (el.matches(".ld-btn, button")) return "btn";
    for (const k of ["ld-fold", "ld-card", "ld-xp", "ld-chip", "ld-safe"]) if (el.classList.contains(k)) return k;
    return `${el.tagName}|${(el.getAttribute("class") || "").replace(/\s+/g, " ").trim()}`;
  };
  // Columnas que apilan piezas (dos columnas de pliegues) y pliegues abiertos miden lo que mide su contenido: no se comparan en alto.
  const freeHeight = (k) => (k.kind === "ld-fold" ? k.el.open : !k.kind.startsWith("ld-") && k.kind !== "btn" && (!!k.el.querySelector(".ld-fold, details") || k.el.querySelectorAll(".ld-card, .ld-xp").length > 1));
  // Un envoltorio con un solo hijo (el <li> de una tarjeta) se estira con la fila aunque la tarjeta no: se mide la pieza de dentro.
  const unwrap = (el) => {
    let n = el;
    while (n.children.length === 1 && !n.matches(".ld-btn, button, a, .ld-fold, .ld-card, .ld-xp, .ld-chip, .ld-safe") && n.firstElementChild instanceof HTMLElement && shown(n.firstElementChild)) n = n.firstElementChild;
    return n.matches(".ld-card, .ld-xp, .ld-fold") ? n : el;
  };
  const boxes = (parent) => [...parent.children].filter((c) => c instanceof HTMLElement && shown(c) && !["absolute", "fixed"].includes(cs(c).position));
  for (const parent of document.body.querySelectorAll("*")) {
    if (!(parent instanceof HTMLElement) || parent.children.length < 2) continue;
    const ps = cs(parent);
    const isGrid = ps.display.includes("grid");
    const isFlex = ps.display.includes("flex");
    const isList = parent.matches("ul, ol");
    if (!isGrid && !isFlex && !isList && ps.display !== "block") continue;
    if (!shown(parent)) continue;
    const kids = boxes(parent);
    if (kids.length < 2) continue;
    const rs = kids.map((k) => ({ el: k, r: rectOf(k), kind: kind(k) }));
    const scrollsX = ps.overflowX === "auto" || ps.overflowX === "scroll";

    // Filas: hermanos del mismo tipo que comparten renglón.
    const rows = [];
    for (const k of rs) {
      const row = rows.find((q) => {
        const o = Math.min(q[0].r.bottom, k.r.bottom) - Math.max(q[0].r.top, k.r.top);
        return o > Math.min(q[0].r.height, k.r.height) * 0.6;
      });
      if (row) row.push(k);
      else rows.push([k]);
    }
    if (isGrid || isFlex) {
      const tracks = isGrid ? ps.gridTemplateColumns.split(" ").map(parseFloat).filter((n) => !Number.isNaN(n)) : [];
      const equalTracks = tracks.length > 1 && tracks.every((t) => Math.abs(t - tracks[0]) <= TOL);
      for (const row of rows) {
        if (row.length < 2) continue;
        const byKind = new Map();
        for (const k of row) byKind.set(k.kind, [...(byKind.get(k.kind) ?? []), k]);
        for (const [kn, same] of byKind) {
          if (same.length < 2) continue;
          const hs = same.map((k) => rectOf(unwrap(k.el)).height);
          if (Math.max(...hs) - Math.min(...hs) > TOL && !same.some(freeHeight)) {
            const odd = same.find((k) => Math.abs(k.r.height - hs[0]) > TOL) ?? same[0];
            add("symmetry", "row-height", odd.el, `en la misma fila hay ${kn === "btn" ? "botones" : "piezas iguales"} de ${[...new Set(hs.map((h) => Math.round(h)))].join(" y ")} px de alto`, same[0].el);
          }
          if (equalTracks && !scrollsX) {
            const ws = same.filter((k) => k.r.width < tracks[0] * 1.5).map((k) => k.r.width);
            if (ws.length > 1 && Math.max(...ws) - Math.min(...ws) > TOL) add("symmetry", "row-width", same[0].el, `columnas de una misma fila con anchos ${[...new Set(ws.map((w) => Math.round(w)))].join(" y ")} px`);
          }
        }
      }
    }
    // Pilas: tres o más hermanos del mismo tipo, uno bajo otro, con la misma separación y los mismos bordes.
    const column = rows.length === rs.length && rs.length >= 3 && new Set(rs.map((k) => k.kind)).size === 1;
    if (column && (isList || rs[0].kind.startsWith("ld-") || isGrid || (isFlex && ps.flexDirection.startsWith("column")))) {
      const sorted = [...rs].sort((a, b) => a.r.top - b.r.top);
      const gaps = sorted.slice(1).map((k, i) => k.r.top - sorted[i].r.bottom);
      if (Math.max(...gaps) - Math.min(...gaps) > TOL) add("symmetry", "rhythm", parent, `separaciones desiguales en la misma lista: ${[...new Set(gaps.map((g) => Math.round(g)))].join(", ")} px`);
      const stretch = isGrid || ps.display === "block" || isList;
      if (stretch && cs(sorted[0].el).display !== "flex") {
        const ls = sorted.map((k) => k.r.left);
        const rr = sorted.map((k) => k.r.right);
        if (Math.max(...ls) - Math.min(...ls) > TOL || (cs(sorted[0].el).display !== "inline-flex" && !["ld-chip", "btn"].includes(sorted[0].kind) && Math.max(...rr) - Math.min(...rr) > TOL && ps.justifyItems !== "start")) {
          add("symmetry", "stack-align", parent, "piezas iguales apiladas con bordes laterales distintos");
        }
      }
    }
  }
  // Pliegues de primer nivel en una sola columna: todos con los mismos bordes.
  if (vw <= 480 && main) {
    const folds = [...main.querySelectorAll(".ld-fold")].filter((f) => shown(f) && !f.parentElement.closest(".ld-fold, .ld-card"));
    const m = rectOf(main);
    const ms = cs(main);
    const cl = m.left + parseFloat(ms.paddingLeft);
    const cr = m.right - parseFloat(ms.paddingRight);
    for (const f of folds) {
      const r = rectOf(f);
      if (Math.abs(r.left - cl) > TOL || Math.abs(r.right - cr) > TOL) add("symmetry", "fold-align", f, `pliegue de ${r.left.toFixed(1)} a ${r.right.toFixed(1)}; la columna va de ${cl.toFixed(1)} a ${cr.toFixed(1)}`);
    }
  }

  /* ── tap-target ── */
  if (touch) {
    const targets = [];
    for (const it of items) {
      if (!it.control) continue;
      let el = it.el;
      let r = rectOf(el);
      // Casillas y radios: el objetivo es la etiqueta que las envuelve.
      if (el.matches('input[type="checkbox"], input[type="radio"]')) {
        const label = el.closest("label") || (el.id && document.querySelector(`label[for="${el.id}"]`));
        if (label) {
          el = label;
          r = rectOf(label);
        }
      }
      // Campos de texto dentro de un `.ld-field`: el objetivo es el campo entero.
      if (el.matches("input, textarea, select") && el.parentElement?.classList.contains("ld-field")) r = rectOf(el.parentElement);
      const c = clip(r, clipFor(it.el));
      if (!c) continue;
      targets.push({ el, r, src: it.el, layer: it.layer, inline: it.inline });
    }
    for (const t of targets) {
      if (t.r.width < 44 - 0.5 || t.r.height < 44 - 0.5) add("tap-target", "size", t.el, `objetivo de ${Math.round(t.r.width)}×${Math.round(t.r.height)} px (mínimo 44×44)`);
    }
    for (let i = 0; i < targets.length; i++) {
      for (let j = i + 1; j < targets.length; j++) {
        const a = targets[i];
        const b = targets[j];
        if (a.layer !== b.layer || a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
        if (a.inline && b.inline) continue;
        const dx = Math.max(0, Math.max(a.r.left, b.r.left) - Math.min(a.r.right, b.r.right));
        const dy = Math.max(0, Math.max(a.r.top, b.r.top) - Math.min(a.r.bottom, b.r.bottom));
        if (dx === 0 && dy === 0) continue; // se montan: eso es de `overlap`
        if (dx < 8 - 0.5 && dy < 8 - 0.5) add("tap-target", "spacing", a.el, `a ${Math.round(Math.max(dx, dy))} px de su vecino (mínimo 8)`, b.el);
      }
    }
  }

  /* ── clipped-text ── */
  for (const it of items) {
    if (!it.hasText || it.inline) continue;
    const el = it.el;
    const s = cs(el);
    const overX = el.scrollWidth - el.clientWidth;
    const overY = el.scrollHeight - el.clientHeight;
    const fs = parseFloat(s.fontSize);
    if (s.overflowX === "visible" && overX > 1 && el.clientWidth > 0) add("clipped-text", "spill", el, `el texto se sale ${overX}px de su caja por el lado`);
    else if (s.overflowY === "visible" && s.overflowX === "visible" && overY > Math.max(4, fs * 0.45) && el.clientHeight > 0 && !el.matches("textarea")) add("clipped-text", "spill", el, `el texto se sale ${overY}px de su caja por abajo`);
    else if (s.textOverflow === "ellipsis" && s.overflowX !== "visible" && overX > 1 && !el.getAttribute("title")) add("clipped-text", "ellipsis", el, `recortado con puntos suspensivos (faltan ${overX}px)`);
    else if (s.webkitLineClamp && s.webkitLineClamp !== "none" && overY > 2) add("clipped-text", "clamp", el, `recortado a ${s.webkitLineClamp} líneas (faltan ${overY}px)`);
    else if (s.overflowX === "hidden" && s.textOverflow !== "ellipsis" && overX > 1 && s.whiteSpace === "nowrap") add("clipped-text", "cut", el, `cortado sin aviso (faltan ${overX}px)`);
  }

  // Texto de ayuda de un campo (placeholder) que no cabe: se parte o se queda a medias.
  const ruler = document.createElement("canvas").getContext("2d");
  for (const it of items) {
    const el = it.el;
    if (!el.matches("input, textarea") || !el.placeholder || el.value) continue;
    const s = cs(el);
    ruler.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const need = ruler.measureText(el.placeholder).width;
    // El ancho útil sale de la caja calculada: en Chromium `clientWidth` de un <input> ya viene sin relleno y el de un <textarea> no.
    const box = el.getBoundingClientRect().width - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth);
    const room = box - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.5;
    const lines = el.matches("textarea") ? Math.max(1, Math.floor((el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) + 2) / lh)) : 1;
    // En varias líneas el texto parte por palabras: se deja un 15 % de margen por línea.
    if (need > (lines === 1 ? room + 1 : room * lines * 0.85)) add("clipped-text", "placeholder", el, `el texto de ayuda «${el.placeholder.slice(0, 28)}» necesita ${Math.round(need)}px y el campo tiene ${Math.round(room)}px${lines > 1 ? ` × ${lines} líneas` : ""}`);
  }
  // Texto o control recortado por una caja antepasada con overflow oculto: una parte no se ve y no hay forma de llegar a ella.
  for (const it of items) {
    if (it.picture && !it.control) continue;
    const el = it.el;
    const own = cs(el);
    if (own.textOverflow === "ellipsis" || (own.webkitLineClamp && own.webkitLineClamp !== "none")) continue; // eso lo miran `ellipsis` y `clamp`
    const raws = it.control ? [rectOf(el)] : textRects(el);
    let cut = null;
    for (const r of raws) {
      for (let n = el.parentElement; n && n !== document.documentElement && !cut; n = n.parentElement) {
        const s = cs(n);
        const b = rectOf(n);
        const hx = s.overflowX === "hidden" || s.overflowX === "clip";
        const hy = s.overflowY === "hidden" || s.overflowY === "clip";
        const dx = Math.max(b.left - r.left, r.right - b.right);
        const dy = Math.max(b.top - r.top, r.bottom - b.bottom);
        if ((hx && dx > 2) || (hy && dy > 2 && !n.matches(".ld-fold-hint, [class*='line-clamp']"))) cut = { by: n, px: Math.round(hx && dx > 2 ? dx : dy), axis: hx && dx > 2 ? "ancho" : "alto" };
        if ((s.overflowX !== "visible" && s.overflowX !== "hidden" && s.overflowX !== "clip") || s.position === "fixed") break;
      }
      if (cut) break;
    }
    if (cut && cs(cut.by).textOverflow !== "ellipsis") add("clipped-text", "cut-by-parent", el, `${cut.px}px quedan fuera de una caja que recorta (${cut.axis})`, cut.by);
  }

  /* ── safe-area ── */
  if (state.scroll === "top" && dock) {
    const declared = (el, prop) => {
      const found = [];
      const walk = (rules) => {
        for (const rule of rules) {
          if (rule.cssRules && !rule.selectorText) walk(rule.cssRules);
          else if (rule.selectorText && rule.style?.getPropertyValue(prop)) {
            try {
              if (el.matches(rule.selectorText)) found.push(rule.style.getPropertyValue(prop));
            } catch {
              /* selector que este navegador no entiende */
            }
            if (rule.cssRules?.length) walk(rule.cssRules);
          }
        }
      };
      for (const sheet of document.styleSheets) {
        try {
          walk(sheet.cssRules);
        } catch {
          /* hoja de otro origen */
        }
      }
      return found;
    };
    if (!declared(dock, "bottom").some((v) => v.includes("safe-area-inset-bottom"))) add("safe-area", "dock", dock, "la barra inferior no usa env(safe-area-inset-bottom) en `bottom`");
    if (main && !declared(main, "padding-bottom").some((v) => v.includes("safe-area-inset-bottom"))) add("safe-area", "main", main, "el final de la página no suma env(safe-area-inset-bottom) al hueco de la barra inferior");
    const meta = document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "";
    if (!meta.includes("viewport-fit=cover")) add("safe-area", "viewport", document.body, "falta viewport-fit=cover: env(safe-area-inset-*) vale 0");
  }

  const content = main ? { left: rectOf(main).left + parseFloat(cs(main).paddingLeft), right: vw - (rectOf(main).right - parseFloat(cs(main).paddingRight)) } : null;
  return { findings: out, content, shell: !!dock };
}

/** Anclas: al saltar a un `id`, su contenido no puede quedar bajo la cabecera fija. */
function measureAnchors() {
  const header = document.querySelector("body header");
  if (!header || !["sticky", "fixed"].includes(getComputedStyle(header).position)) return [];
  const ids = new Set(["contenido"]);
  for (const a of document.querySelectorAll('a[href*="#"]')) {
    const u = new URL(a.href, location.href);
    if (u.pathname === location.pathname && u.hash.length > 1) ids.add(decodeURIComponent(u.hash.slice(1)));
  }
  const out = [];
  const before = window.scrollY;
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el || !el.checkVisibility()) continue;
    el.scrollIntoView({ block: "start", behavior: "instant" });
    const hb = header.getBoundingClientRect().bottom;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let top = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.nodeValue.trim() || !n.parentElement.checkVisibility({ checkVisibilityCSS: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width > 1 && r.height > 1) {
        top = r.top;
        break;
      }
    }
    if (top !== null && top < hb - 1) out.push({ rule: "covered", sub: "anchor", el: `#${id}`, msg: `al saltar a #${id}, su primer texto queda ${Math.round(hb - top)} px bajo la cabecera (falta scroll-margin-top)` });
  }
  window.scrollTo(0, before);
  return out;
}

/* ───────────────────────── Recorrido ───────────────────────── */
const viewports = Object.entries(VIEWPORTS).filter(([name]) => !only.vp || only.vp.includes(name));
const roles = ROLES.filter((r) => !only.role || only.role === r);
await mkdir(OUT, { recursive: true });
if (SHOTS) await mkdir(`${OUT}/layout-shots`, { recursive: true });

const browser = await chromium.launch();
const raw = [];
const gutters = [];
const problems = [];
let visited = 0;

async function settle(page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(120);
}

/** Si el servidor se reinicia a mitad del recorrido, espera (hasta un minuto) y vuelve a intentarlo. */
async function visit(page, url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await page.goto(url, { waitUntil: "domcontentloaded" });
      if (res && res.status() >= 500 && attempt < 20) throw new Error(`HTTP ${res.status()}`);
      return res;
    } catch (e) {
      if (attempt >= 20) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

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

async function auditRole(role) {
  const routes = [...ROUTES[role], ...(EXTRA_AUDIT_ROUTES[role] ?? [])].filter((r) => !only.route || r.includes(only.route));
  if (routes.length === 0) return;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", hasTouch: true });
  await ctx.addCookies([{ name: "afr_adult", value: "1", url: BASE }]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`[${role}] pageerror: ${e.message}`));
  // Una hoja de estilos o un script que no carga deja la página sin maquetar: medirla así no vale.
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().startsWith(BASE) && /\.(css|js|woff2?)(\?|$)/.test(r.url())) problems.push(`[${role}] ${r.url().replace(BASE, "")} → HTTP ${r.status()}`);
  });
  if (role !== "anon") {
    await visit(page, `${BASE}/entrar`);
    await page.locator(`form:has(input[value="${role}"]) button`).click();
    await page.waitForURL(/\/(feed|studio|admin|templo)/);
  }
  for (const [vpName, vp] of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const route of routes) {
      if (vp.only && !vp.only.includes(route)) continue;
      await palacePass(ctx, route);
      const res = await visit(page, `${BASE}${route}`);
      if (!res || res.status() >= 400) {
        problems.push(`[${role}/${vpName}] ${route} → HTTP ${res?.status()}`);
        continue;
      }
      await settle(page);
      const record = (state, findings) => {
        for (const f of findings) if (!only.rule || only.rule === f.rule) raw.push({ ...f, role, route, vp: vpName, state });
      };
      const run = async (stateName, scroll) => {
        const res2 = await page.evaluate(measure, { touch: vp.touch, intentional: INTENTIONAL, state: { scroll } });
        record(stateName, res2.findings);
        return res2;
      };
      const shot = async (name) => {
        if (SHOTS && SHOT_VIEWPORTS.includes(vpName)) await page.screenshot({ path: `${OUT}/layout-shots/${role}${route.replace(/[^a-z0-9]+/gi, "_")}-${vpName}-${name}.png` });
      };

      // 1) Tal como llega, arriba.
      await page.evaluate(() => window.scrollTo(0, 0));
      const top = await run("plegado", "top");
      if (top.content && top.content.left > 0) gutters.push({ role, route, vp: vpName, ...top.content });
      await shot("1-arriba");
      // 2) En medio (solo captura) y al final.
      if (SHOTS && SHOT_VIEWPORTS.includes(vpName)) {
        await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
        await page.waitForTimeout(80);
        await shot("2-medio");
      }
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(150);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await run("plegado", "bottom");
      await shot("3-abajo");
      // 3) Anclas.
      record("plegado", await page.evaluate(measureAnchors));
      // 4) Todo desplegado: lo que hay dentro de cada pliegue también se mide.
      const opened = await page.evaluate(() => {
        window.scrollTo(0, 0);
        let n = 0;
        for (const d of document.querySelectorAll("details:not([open])")) {
          d.removeAttribute("name");
          d.open = true;
          n++;
        }
        for (const d of document.querySelectorAll("details[name]")) d.removeAttribute("name");
        return n;
      });
      if (opened > 0) {
        await page.waitForTimeout(120);
        await run("desplegado", "top");
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(100);
        await run("desplegado", "bottom");
        await shot("4-desplegado-abajo");
      }
      // 5) Diálogos: se abren uno a uno y se mide lo de dentro.
      for (const m of MODALS.filter((x) => x.role === role && x.route === route)) {
        await page.evaluate(() => window.scrollTo(0, 0));
        const opener = page.getByRole("button", { name: m.open, exact: true }).first();
        const ok = await opener.click({ timeout: 4000 }).then(() => page.locator("dialog[open]").waitFor({ timeout: 4000 })).then(() => true, () => false);
        if (!ok) {
          problems.push(`[${role}/${vpName}] ${route}: no se abrió el diálogo «${m.open}»`);
          continue;
        }
        await page.waitForTimeout(150);
        const dlg = await page.evaluate(measure, { touch: vp.touch, intentional: INTENTIONAL, state: { scroll: "none" } });
        record(`diálogo «${m.open}»`, dlg.findings);
        await shot(`5-dialogo-${m.open.replace(/[^a-z0-9]+/gi, "_")}`);
        await page.keyboard.press("Escape");
        await page.locator("dialog[open]").waitFor({ state: "detached", timeout: 2000 }).catch(() => {});
      }
      // 6) Textos largos: alias de 24 caracteres (el máximo que admite el alta) y nombres largos, sin tocar datos.
      await page.evaluate(() => {
        window.scrollTo(0, 0);
        const LONG_ALIAS = "alias.de.24.caracteres.x";
        const LONG_NAME = "Maximiliana Covadonga de la Santísima";
        const walker = document.createTreeWalker(document.querySelector("main") ?? document.body, NodeFilter.SHOW_TEXT);
        const nodes = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
        for (const n of nodes) {
          const t = n.nodeValue.trim();
          if (/^@[\w.]{3,}$/.test(t)) n.nodeValue = `@${LONG_ALIAS}`;
          else if (/^[\w.]+\.[\w.]+$/.test(t) && !t.includes(" ")) n.nodeValue = LONG_ALIAS;
          else if (/^(Valeria Noir|Isis Dorada|Lucrezia V\.|Adrián|Adrian)$/.test(t)) n.nodeValue = LONG_NAME;
        }
      });
      await page.waitForTimeout(60);
      const long = await page.evaluate(measure, { touch: false, intentional: INTENTIONAL, state: { scroll: "none" } });
      record("textos largos", long.findings.filter((f) => ["overflow-x", "overlap"].includes(f.rule) || (f.rule === "clipped-text" && ["spill", "cut"].includes(f.sub))));
      visited++;
      if (!QUIET) console.log(`ok  ${role.padEnd(12)} ${vpName.padEnd(9)} ${route}`);
    }
  }
  await ctx.close();
}

/**
 * Mide un trozo de HTML suelto (el <main> de una pantalla que la demostración no puede abrir).
 * Lo coloca en lugar del <main> de /entrar: mismo origen, misma hoja de estilos y mismas fuentes que la app.
 */
async function auditHtml(file) {
  const body = await readFile(file, "utf8");
  const route = `html:${file.split("/").pop()}`;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", hasTouch: true });
  await ctx.addCookies([{ name: "afr_adult", value: "1", url: BASE }]);
  const page = await ctx.newPage();
  for (const [vpName, vp] of viewports) {
    if (vp.only) continue;
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await visit(page, `${BASE}/entrar`);
    await settle(page);
    const swapped = await page.evaluate((html) => {
      const main = document.querySelector("main");
      if (!main) return false;
      main.outerHTML = html;
      return true;
    }, body);
    if (!swapped) throw new Error(`${BASE}/entrar no tiene <main> donde colocar el HTML`);
    await settle(page);
    for (const scroll of ["top", "bottom"]) {
      await page.evaluate((s) => window.scrollTo(0, s === "top" ? 0 : document.documentElement.scrollHeight), scroll);
      await page.waitForTimeout(80);
      const res = await page.evaluate(measure, { touch: vp.touch, intentional: INTENTIONAL, state: { scroll } });
      for (const f of res.findings) if (!only.rule || only.rule === f.rule) raw.push({ ...f, role: "html", route, vp: vpName, state: "plegado" });
      if (SHOTS && SHOT_VIEWPORTS.includes(vpName)) await page.screenshot({ path: `${OUT}/layout-shots/html_${route.replace(/[^a-z0-9]+/gi, "_")}-${vpName}-${scroll === "top" ? "1-arriba" : "3-abajo"}.png` });
    }
    visited++;
    if (!QUIET) console.log(`ok  html         ${vpName.padEnd(9)} ${route}`);
  }
  await ctx.close();
}

if (HTML) await auditHtml(HTML);
else await Promise.all(roles.map((r) => auditRole(r)));
await browser.close();

/* ── Un solo margen lateral por tamaño: todas las pantallas con barra comparten la misma columna ── */
if (!only.rule || only.rule === "symmetry") {
  const byVp = new Map();
  for (const g of gutters) byVp.set(g.vp, [...(byVp.get(g.vp) ?? []), g]);
  for (const [vp, list] of byVp) {
    const count = new Map();
    for (const g of list) count.set(g.left.toFixed(0), (count.get(g.left.toFixed(0)) ?? 0) + 1);
    const mode = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
    for (const g of list) {
      if (VIEWPORTS[vp].width <= 480 && Math.abs(g.left - Number(mode)) > 1) raw.push({ rule: "symmetry", sub: "gutter", el: "main", msg: `margen lateral ${g.left.toFixed(1)} px; el resto de pantallas usa ${mode}`, role: g.role, route: g.route, vp, state: "plegado" });
    }
  }
}

/* ── Informe: un hallazgo por pantalla, regla y elemento; los tamaños se agrupan ── */
const groups = new Map();
for (const f of raw) {
  const key = [f.rule, f.sub, f.role, f.route, f.el, f.other ?? ""].join("|");
  const g = groups.get(key) ?? { ...f, vps: new Set(), states: new Set() };
  g.vps.add(f.vp);
  g.states.add(f.state);
  groups.set(key, g);
}
const findings = [...groups.values()].map((g) => ({ rule: g.rule, sub: g.sub, role: g.role, route: g.route, el: g.el, other: g.other, msg: g.msg, viewports: [...g.vps], states: [...g.states] }));
const perRule = Object.fromEntries(Object.keys(RULES).map((r) => [r, { hallazgos: 0, mediciones: 0 }]));
for (const f of findings) perRule[f.rule].hallazgos++;
for (const f of raw) perRule[f.rule].mediciones++;

// Los casos de eval/layout.jsonl son el mínimo que debe quedar medido y limpio.
const cases = (await readFile(new URL("../eval/layout.jsonl", import.meta.url), "utf8").catch(() => "")).split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
const caseResults = cases.map((c) => {
  const hits = raw.filter((f) => f.role === c.role && f.route === c.route && f.vp === c.viewport && f.rule === c.rule && (!c.sub || f.sub === c.sub));
  return { ...c, hallazgos: hits.length, ok: hits.length === (c.expect?.findings ?? 0) };
});

await writeFile(`${OUT}/layout-audit.json`, JSON.stringify({ base: BASE, visited, perRule, findings, cases: caseResults, problems }, null, 2));

console.log(`\nAuditoría de maquetación · ${visited} pantallas medidas (rol × ruta × tamaño)`);
console.log("\nRegla            hallazgos   (mediciones sin agrupar)");
for (const [rule, n] of Object.entries(perRule)) console.log(`${rule.padEnd(16)} ${String(n.hallazgos).padStart(6)}      ${n.mediciones}`);

if (findings.length) {
  console.log("\nHALLAZGOS");
  for (const rule of Object.keys(RULES)) {
    const list = findings.filter((f) => f.rule === rule).sort((a, b) => (a.route + a.sub).localeCompare(b.route + b.sub));
    if (list.length === 0) continue;
    console.log(`\n── ${rule}: ${RULES[rule]}`);
    for (const f of list) {
      console.log(`  [${f.role}] ${f.route} · ${f.sub} · ${f.viewports.join(", ")}${f.states.length > 1 || f.states[0] !== "plegado" ? ` · ${f.states.join("+")}` : ""}`);
      console.log(`      ${f.el}${f.other ? `\n      ↔ ${f.other}` : ""}\n      ${f.msg}`);
    }
  }
}
if (cases.length && !only.role && !only.route && !only.vp && !only.rule && !HTML) {
  const bad = caseResults.filter((c) => !c.ok);
  console.log(`\nCasos de eval/layout.jsonl: ${caseResults.length - bad.length} de ${caseResults.length} correctos`);
  for (const c of bad) console.log(`  FALLA ${c.id}: ${c.role} ${c.route} ${c.viewport} ${c.rule} → ${c.hallazgos} hallazgos`);
  if (bad.length) problems.push(`${bad.length} casos de eval/layout.jsonl no se cumplen`);
}
if (problems.length) console.error("\nPROBLEMAS:\n" + problems.join("\n"));
if (findings.length || problems.length) {
  console.error(`\n${findings.length} hallazgos. Detalle en ${OUT}/layout-audit.json`);
  process.exit(1);
}
console.log("\nSin hallazgos.");
