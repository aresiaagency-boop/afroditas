/**
 * Motor de chispas de plasma vivo.
 *
 * Dibuja una imagen o un vídeo con miles de chispas. Cada chispa tiene su sitio en la figura, gira en un
 * círculo pequeño alrededor de él, huye del puntero y vuelve. `burst()` deshace la figura en un torbellino
 * y las chispas la vuelven a formar. No depende de React: recibe un lienzo y una fuente del mismo origen.
 */
export type SparkSource = HTMLVideoElement | HTMLImageElement;

export interface SparkOptions {
  /** Separación entre chispas, en píxeles del lienzo. Menos separación, más chispas. */
  step?: number;
  /** Lado de cada chispa, en píxeles del lienzo. */
  size?: number;
  /** Cuánto se ve la imagen original bajo las chispas cuando la figura está formada (0 a 1). */
  underlay?: number;
  /** Resplandor: segunda pasada de las chispas, algo más grande (0 a 1). */
  bloom?: number;
  /** Luminosidad mínima (0 a 255) para que un punto de la fuente encienda su chispa. */
  threshold?: number;
  /** Punto horizontal de la fuente (0 a 1) donde está el centro de la figura. */
  focusX?: number;
  /** En qué punto horizontal del lienzo (0 a 1) cae ese centro. Una función permite que cambie con el diseño. */
  anchorX?: number | (() => number);
  /** Centro vertical del portal, de 0 a 1 del lienzo. */
  centerY?: number;
  /** Píxeles del lienzo por cada píxel CSS. */
  scale?: number;
}

export interface SparkHandle {
  /** Deshace la figura; las chispas vuelven solas a su sitio. */
  burst(): void;
  /** Empujón suave desde el centro, sin deshacer la figura. */
  pulse(): void;
  /** Mueve el puntero (coordenadas de ventana). `null` lo retira. */
  point(clientX: number | null, clientY?: number): void;
  start(): void;
  stop(): void;
  /** `true` cuando ya ha leído la fuente y está dibujando. */
  ready(): boolean;
}

const TAU = Math.PI * 2;

export function mountSparks(canvas: HTMLCanvasElement, source: SparkSource, options: SparkOptions = {}): SparkHandle | null {
  const o = { step: 4, size: 2, underlay: 0.46, bloom: 0.55, threshold: 34, focusX: 0.68, anchorX: 0.5, centerY: 0.5, scale: 1, ...options };
  const ctx = canvas.getContext("2d");
  const sample = document.createElement("canvas");
  const sctx = sample.getContext("2d", { willReadFrequently: true });
  const sparks = document.createElement("canvas");
  const pctx = sparks.getContext("2d");
  if (!ctx || !sctx || !pctx) return null;

  let W = 0;
  let H = 0;
  let sw = 0;
  let sh = 0;
  let n = 0;
  let cx = 0;
  let cy = 0;
  let anchor = 0.5;
  let hx = new Float32Array(0);
  let hy = hx;
  let x = hx;
  let y = hx;
  let vx = hx;
  let vy = hx;
  let phase = hx;
  let speed = hx;
  let orbit = hx;
  let cell = new Int32Array(0);
  let image: ImageData | null = null;
  let data: Uint8ClampedArray | null = null;
  let px = -1e4;
  let py = -1e4;
  let bursting = false;
  let burstAt = 0;
  let formed = 0;
  let raf = 0;
  let running = false;
  const isVideo = source instanceof HTMLVideoElement;

  function sourceSize(): [number, number] {
    return isVideo ? [source.videoWidth, source.videoHeight] : [source.naturalWidth, source.naturalHeight];
  }

  /**
   * Encaja la fuente a la altura de la rejilla de muestreo y lleva el centro de la figura al ancla.
   * No la estira para cubrir el ancho: en pantallas anchas la figura no crece, y lo que sobra queda vacío.
   */
  function fit(): { dx: number; dy: number; dw: number; dh: number } | null {
    const [w, h] = sourceSize();
    if (!w || !h || !sw || !sh) return null;
    const k = sh / h;
    const dw = w * k;
    return { dx: anchor * sw - o.focusX * dw, dy: 0, dw, dh: sh };
  }

  function layout(): void {
    const w = Math.max(2, Math.round(canvas.clientWidth * o.scale));
    const h = Math.max(2, Math.round(canvas.clientHeight * o.scale));
    if (w === W && h === H) return;
    W = canvas.width = sparks.width = w;
    H = canvas.height = sparks.height = h;
    sw = sample.width = Math.ceil(W / o.step);
    sh = sample.height = Math.ceil(H / o.step);
    image = pctx!.createImageData(W, H);
    n = sw * sh;
    hx = new Float32Array(n);
    hy = new Float32Array(n);
    x = new Float32Array(n);
    y = new Float32Array(n);
    vx = new Float32Array(n);
    vy = new Float32Array(n);
    phase = new Float32Array(n);
    speed = new Float32Array(n);
    orbit = new Float32Array(n);
    cell = new Int32Array(n);
    anchor = typeof o.anchorX === "function" ? o.anchorX() : o.anchorX;
    cx = anchor * W;
    cy = o.centerY * H;
    let i = 0;
    for (let r = 0; r < sh; r++) {
      for (let c = 0; c < sw; c++) {
        hx[i] = (c + 0.2 + Math.random() * 0.6) * o.step;
        hy[i] = (r + 0.2 + Math.random() * 0.6) * o.step;
        cell[i] = (r * sw + c) * 4;
        phase[i] = Math.random() * TAU;
        speed[i] = 0.0016 + Math.random() * 0.0034;
        orbit[i] = (0.6 + Math.random() * 1.9) * o.scale;
        // Nacen en un anillo alrededor del portal y acuden a su sitio.
        const a = Math.random() * TAU;
        const d = (0.28 + Math.random() * 0.34) * Math.min(W, H);
        x[i] = cx + Math.cos(a) * d;
        y[i] = cy + Math.sin(a) * d;
        i++;
      }
    }
    data = null;
  }

  function read(): void {
    const box = fit();
    if (!box) return;
    sctx!.clearRect(0, 0, sw, sh);
    sctx!.drawImage(source, box.dx, box.dy, box.dw, box.dh);
    try {
      data = sctx!.getImageData(0, 0, sw, sh).data;
    } catch {
      data = null; // fuente de otro origen: no se puede leer
    }
  }

  function impulse(force: number, swirl: number): void {
    for (let i = 0; i < n; i++) {
      const dx = x[i]! - cx;
      const dy = y[i]! - cy;
      const d = Math.sqrt(dx * dx + dy * dy) + 1;
      const f = (0.35 + Math.random() * 0.65) * force * o.scale;
      vx[i] = vx[i]! + (dx / d) * f - (dy / d) * f * swirl;
      vy[i] = vy[i]! + (dy / d) * f + (dx / d) * f * swirl;
    }
  }

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    layout();
    if (!data || (isVideo && !source.paused && !source.ended)) read();
    if (!data || !image) return;
    if (bursting && now - burstAt > 1500) bursting = false;
    const gathering = !bursting;
    formed += ((gathering ? 1 : 0) - formed) * (gathering ? 0.035 : 0.09);
    const k = gathering ? 0.055 : 0;
    const drag = gathering ? 0.86 : 0.972;
    const reach = 120 * o.scale;
    const reach2 = reach * reach;
    const size = o.size;
    const buf = image.data;
    buf.fill(0);
    for (let i = 0; i < n; i++) {
      const q = cell[i]!;
      const r = data[q]!;
      const g = data[q + 1]!;
      const b = data[q + 2]!;
      const lum = r > g ? (r > b ? r : b) : g > b ? g : b;
      const turn = now * speed[i]! + phase[i]!;
      let ax = (hx[i]! + Math.cos(turn) * orbit[i]! - x[i]!) * k;
      let ay = (hy[i]! + Math.sin(turn) * orbit[i]! - y[i]!) * k;
      const dx = x[i]! - px;
      const dy = y[i]! - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < reach2) {
        const d = Math.sqrt(d2) + 0.01;
        const f = (1 - d / reach) * 2.6 * o.scale;
        ax += (dx / d) * f;
        ay += (dy / d) * f;
      }
      vx[i] = (vx[i]! + ax) * drag;
      vy[i] = (vy[i]! + ay) * drag;
      x[i] = x[i]! + vx[i]!;
      y[i] = y[i]! + vy[i]!;
      if (lum < o.threshold) continue;
      const X = x[i]! | 0;
      const Y = y[i]! | 0;
      if (X < 0 || Y < 0 || X > W - size || Y > H - size) continue;
      const flicker = 0.62 + 0.38 * Math.sin(now * speed[i]! * 2.7 + phase[i]! * 3.1);
      const alpha = Math.min(1, (lum / 255) * 1.35) * flicker * (0.7 + 0.3 * formed) * 255;
      const R = Math.min(255, r * 1.12 + 26);
      const G = Math.min(255, g * 1.05 + 8);
      const B = Math.min(255, b * 1.1 + 22);
      for (let oy = 0; oy < size; oy++) {
        let p = ((Y + oy) * W + X) * 4;
        for (let ox = 0; ox < size; ox++, p += 4) {
          if (buf[p]! < R) buf[p] = R;
          if (buf[p + 1]! < G) buf[p + 1] = G;
          if (buf[p + 2]! < B) buf[p + 2] = B;
          buf[p + 3] = buf[p + 3]! + alpha;
        }
      }
    }
    pctx!.putImageData(image, 0, 0);
    ctx!.globalCompositeOperation = "source-over";
    ctx!.clearRect(0, 0, W, H);
    ctx!.globalCompositeOperation = "lighter";
    if (o.underlay) {
      ctx!.globalAlpha = o.underlay * formed;
      ctx!.drawImage(sample, 0, 0, sw, sh, 0, 0, sw * o.step, sh * o.step);
    }
    if (o.bloom) {
      ctx!.globalAlpha = o.bloom;
      ctx!.drawImage(sparks, -2 * o.scale, -2 * o.scale, W + 4 * o.scale, H + 4 * o.scale);
    }
    ctx!.globalAlpha = 1;
    ctx!.drawImage(sparks, 0, 0);
  }

  return {
    burst() {
      if (bursting) return;
      bursting = true;
      burstAt = performance.now();
      impulse(6, 0.9);
    },
    pulse() {
      if (!bursting) impulse(2.2, 0.35);
    },
    point(clientX, clientY = 0) {
      if (clientX === null) {
        px = py = -1e4;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      px = ((clientX - rect.left) / rect.width) * W;
      py = ((clientY - rect.top) / rect.height) * H;
    },
    start() {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    ready: () => data !== null,
  };
}
