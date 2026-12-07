/**
 * Motor de diamantes de plasma vivo (WebGL2).
 *
 * Dibuja una imagen o un vídeo con miles de diamantes rosa tallados, ordenados en una retícula de rombos.
 * El tono de la figura lo dan el tamaño y el brillo de cada diamante: no hay más colores que el rosa.
 * Los dos ojos son la excepción: esmeraldas verde profundo con luz propia.
 *
 * Cada diamante tiene su sitio, gira en un círculo pequeño alrededor de él, huye del puntero y vuelve.
 * `burst()` deshace la figura en un torbellino y los diamantes la vuelven a formar. Un anillo de polvo de
 * diamante gira siempre alrededor y una onda de luz recorre la figura cada pocos segundos.
 *
 * No depende de React: recibe un lienzo y una fuente del mismo origen. La fuente se sube a la tarjeta gráfica
 * como textura; el color se decide en el sombreador, así que no hay lectura de píxeles en JavaScript.
 */
export type SparkSource = HTMLVideoElement | HTMLImageElement;

/** Un punto de la fuente, de 0 a 1 en horizontal y vertical. */
export type SourcePoint = readonly [number, number];

export interface EyeTrack {
  /** Centros de los dos ojos cuando se encienden y cuando la figura termina de asentarse. */
  from: readonly [SourcePoint, SourcePoint];
  to: readonly [SourcePoint, SourcePoint];
  /** Segundo del vídeo en que empiezan a encenderse y segundo en que la cabeza deja de moverse. */
  onAt: number;
  settleAt: number;
  /** Radio horizontal de cada ojo, en fracción del alto de la fuente. */
  radius: number;
}

export interface SparkOptions {
  /** Diagonal de cada rombo de la retícula, en píxeles CSS. Menos diagonal, más diamantes y más detalle. */
  step?: number;
  /** Luminosidad mínima (0 a 1) para que un punto de la fuente encienda su diamante. */
  threshold?: number;
  /** Cuánto se ve la figura, en rosa, bajo los diamantes (0 a 1). Ayuda a leer el rostro. */
  underlay?: number;
  /** Punto horizontal de la fuente (0 a 1) donde está el centro de la figura. */
  focusX?: number;
  /** En qué punto horizontal del lienzo (0 a 1) cae ese centro. Una función permite que cambie con el diseño. */
  anchorX?: number | (() => number);
  /** Centro vertical del portal, de 0 a 1 del lienzo. */
  centerY?: number;
  /** Radio, en fracción del alto del lienzo, más allá del cual no se crean diamantes (los tapa la máscara). */
  reach?: number;
  /** Tope de píxeles reales por píxel CSS. La alta resolución sale de aquí. */
  maxDpr?: number;
  /** Si la tarjeta gráfica no da para más, baja la resolución sola. Por defecto, sí. */
  adaptive?: boolean;
  /** Ritmo del movimiento: 1 es el normal; por debajo todo va más despacio y la física da menos pasos. */
  tempo?: number;
  /** Tope de fotogramas por segundo. Los que sobran se saltan sin calcular ni dibujar: menos trabajo para el equipo. */
  fps?: number;
  /** Se llama una vez si ni con la resolución mínima se mueve con soltura: quien monta el motor decide qué enseñar. */
  onGiveUp?: () => void;
  /** Los ojos de esmeralda. Sin esto, toda la figura es rosa. */
  eyes?: EyeTrack;
}

export interface SparkHandle {
  /** Deshace la figura; los diamantes vuelven solos a su sitio. */
  burst(): void;
  /** Empujón suave desde el centro, sin deshacer la figura. */
  pulse(): void;
  /** Mueve el puntero (coordenadas de ventana). `null` lo retira. */
  point(clientX: number | null, clientY?: number): void;
  start(): void;
  stop(): void;
  /** `true` cuando ya ha subido la fuente y está dibujando. */
  ready(): boolean;
  /** Libera lo que el motor creó en la tarjeta gráfica. Después de llamarlo no se puede volver a usar. */
  destroy(): void;
}

const TAU = Math.PI * 2;

const VERT = `#version 300 es
precision highp float;
in vec2 aPos;
in vec2 aUv;
in vec4 aSeed;
uniform sampler2D uSrc;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uTime;
uniform float uFormed;
uniform float uSprite;
uniform float uThreshold;
uniform float uAspect;
uniform vec4 uEyes;
uniform float uEyeOn;
uniform float uEyeRadius;
out vec3 vColor;
out float vGlint;
out float vEye;

// Solo rosa: de magenta profundo a rosa casi blanco.
vec3 rose(float l) {
  vec3 deep = vec3(0.36, 0.01, 0.22);
  vec3 pink = vec3(1.0, 0.078, 0.576);
  vec3 soft = vec3(1.0, 0.5, 0.79);
  vec3 lite = vec3(1.0, 0.9, 0.96);
  vec3 c = mix(deep, pink, smoothstep(0.06, 0.45, l));
  c = mix(c, soft, smoothstep(0.45, 0.78, l));
  return mix(c, lite, smoothstep(0.78, 1.0, l));
}

void main() {
  float dust = step(aUv.x, -5.0);
  vec3 src = texture(uSrc, clamp(aUv, 0.0, 1.0)).rgb;
  float peak = max(src.r, max(src.g, src.b));
  float tone = mix(dot(src, vec3(0.299, 0.587, 0.114)), peak, 0.5);
  float lit = mix(smoothstep(uThreshold, uThreshold + 0.1, peak), 1.0, dust);
  tone = mix(tone, 0.45 + 0.4 * aSeed.z, dust);

  // Ojos: una elipse alrededor de cada centro, solo cuando ya se han encendido.
  vec2 dl = (aUv - uEyes.xy) * vec2(uAspect, 1.9);
  vec2 dr = (aUv - uEyes.zw) * vec2(uAspect, 1.9);
  float de = min(length(dl), length(dr));
  float eye = (1.0 - smoothstep(uEyeRadius * 0.6, uEyeRadius, de)) * uEyeOn * (1.0 - dust);

  // Onda de luz que sale del centro cada pocos segundos.
  float reach = length((aPos - uCenter) / uRes.y);
  float wave = exp(-pow((reach - fract(uTime * 0.00022) * 0.9) * 11.0, 2.0)) * uFormed;

  float twinkle = 0.86 + 0.14 * sin(uTime * aSeed.y * 2.3 + aSeed.x * 3.1);
  // Destello: unos pocos diamantes brillantes lanzan un rayo de cuatro puntas un instante.
  float flash = pow(max(0.0, sin(uTime * (0.0005 + aSeed.w * 0.0009) + aSeed.x * 7.0)), 64.0);
  float glint = (flash * smoothstep(0.5, 0.8, tone) + wave * 0.3 * step(0.86, aSeed.w)) * mix(1.0, 0.6, dust);

  float eyePulse = 0.75 + 0.25 * sin(uTime * 0.0041 + aSeed.x);
  // Esmeralda: verde profundo en el borde, más viva en el centro. Sin azul, para que no se vaya a turquesa.
  vec3 emerald = mix(vec3(0.0, 0.15, 0.065), vec3(0.02, 0.66, 0.27), 1.0 - smoothstep(0.0, uEyeRadius * 0.75, de));
  float gain = lit * twinkle * (0.35 + 0.65 * uFormed) * mix(0.3 + 0.95 * tone + wave * 0.3, 0.5 * uFormed, dust);
  vColor = mix(rose(clamp(tone + wave * 0.2, 0.0, 1.0)) * gain, emerald * (0.7 + 0.3 * eyePulse) * uFormed, eye);
  vEye = eye;
  vGlint = max(glint * lit * (1.0 - eye), eye * 0.5 * pow(max(0.0, sin(uTime * 0.0023 + aSeed.x * 5.0)), 10.0));

  // Respiración: toda la figura se ensancha y se recoge muy despacio.
  vec2 p = uCenter + (aPos - uCenter) * (1.0 + 0.0055 * sin(uTime * 0.0009) * uFormed);
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
  float grow = mix(0.94 + 0.1 * tone, 0.45 + 0.5 * aSeed.z, dust);
  float visible = step(0.012, max(vColor.r, vColor.g));
  gl_PointSize = uSprite * (grow + vGlint * 1.7 + eye * 0.3) * visible;
}`;

const FRAG = `#version 300 es
precision mediump float;
in vec3 vColor;
in float vGlint;
in float vEye;
out vec4 outColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = abs(p.x) + abs(p.y);
  // La piedra ocupa el rombo interior; fuera queda su halo.
  float gem = 1.0 - smoothstep(0.74, 0.82, d);
  float table = 1.0 - smoothstep(0.24, 0.32, d);
  // Cuatro facetas con la luz arriba a la izquierda.
  float facet = p.y < 0.0 ? (p.x < 0.0 ? 1.0 : 0.72) : (p.x < 0.0 ? 0.56 : 0.36);
  float shade = mix(facet, 1.25, table);
  float rim = smoothstep(0.62, 0.76, d) * gem * 0.3;
  float halo = pow(max(0.0, 1.0 - d * 0.7), 3.0) * 0.16;
  // Rayo de cuatro puntas.
  float ray = max(0.0, 1.0 - abs(p.x) * 12.0) * max(0.0, 1.0 - abs(p.y)) + max(0.0, 1.0 - abs(p.y) * 12.0) * max(0.0, 1.0 - abs(p.x));
  vec3 white = mix(vec3(1.0, 0.9, 0.96), vec3(0.5, 1.0, 0.72), vEye);
  vec3 c = vColor * (gem * (shade + rim) + halo) + white * (gem * table * 0.22 * max(vColor.r, vColor.g) + ray * vGlint);
  // Luz que se suma: sobre lo oscuro no deja nada, sobre la figura la talla en facetas.
  outColor = vec4(c, 0.0);
}`;

const UNDER_VERT = `#version 300 es
in vec2 aCorner;
void main() {
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

const UNDER_FRAG = `#version 300 es
precision mediump float;
uniform sampler2D uSrc;
uniform vec2 uRes;
uniform vec4 uBox;
uniform float uAmount;
uniform float uAspect;
uniform vec4 uEyes;
uniform float uEyeOn;
uniform float uEyeRadius;
uniform float uPulse;
out vec4 outColor;

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = (px - uBox.xy) / uBox.zw;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
  vec3 src = texture(uSrc, uv).rgb;
  float tone = mix(dot(src, vec3(0.299, 0.587, 0.114)), max(src.r, max(src.g, src.b)), 0.5);
  vec3 pink = mix(vec3(0.3, 0.01, 0.18), vec3(1.0, 0.3, 0.68), smoothstep(0.05, 0.85, tone)) * tone;
  // Luz propia de las esmeraldas: un resplandor verde que late alrededor de cada ojo.
  vec2 dl = (uv - uEyes.xy) * vec2(uAspect, 1.5);
  vec2 dr = (uv - uEyes.zw) * vec2(uAspect, 1.5);
  float spread = uEyeRadius * uEyeRadius * 1.6;
  float glow = (exp(-dot(dl, dl) / spread) + exp(-dot(dr, dr) / spread)) * uEyeOn;
  // Dentro del ojo no queda rosa; alrededor, un halo verde que late.
  vec3 c = pink * uAmount * (1.0 - min(1.0, glow * 1.6)) + vec3(0.0, 0.5, 0.2) * glow * (0.22 + 0.3 * uPulse);
  outColor = vec4(c, 0.0);
}`;

function compile(gl: WebGL2RenderingContext, vert: string, frag: string): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function mountSparks(canvas: HTMLCanvasElement, source: SparkSource, options: SparkOptions = {}): SparkHandle | null {
  const o = { step: 3.4, threshold: 0.1, underlay: 0.5, focusX: 0.68, anchorX: 0.5, centerY: 0.5, reach: 0.64, maxDpr: 2, adaptive: true, tempo: 1, fps: 60, ...options };
  /** Milisegundos mínimos entre dos fotogramas dibujados; 0 = sin tope. */
  const gap = o.fps < 60 ? 1000 / o.fps : 0;
  const context = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
  if (!context) return null;
  const gl: WebGL2RenderingContext = context;
  const isVideo = source instanceof HTMLVideoElement;

  let program: WebGLProgram | null = null;
  let under: WebGLProgram | null = null;
  let texture: WebGLTexture | null = null;
  let posBuffer: WebGLBuffer | null = null;
  let staticBuffer: WebGLBuffer | null = null;
  let quadBuffer: WebGLBuffer | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let quadVao: WebGLVertexArrayObject | null = null;
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  const u = (owner: WebGLProgram, name: string) => {
    const key = `${owner === program ? "p" : "u"}:${name}`;
    if (!uniforms.has(key)) uniforms.set(key, gl.getUniformLocation(owner, name));
    return uniforms.get(key) ?? null;
  };

  let W = 0;
  let H = 0;
  let cssW = 0;
  let cssH = 0;
  let quality = 1;
  let dpr = 1;
  let grid = 4;
  let n = 0;
  let figure = 0;
  let cx = 0;
  let cy = 0;
  let box = { dx: 0, dy: 0, dw: 1, dh: 1 };
  let aspect = 16 / 9;
  let pos = new Float32Array(0);
  let hx = pos;
  let hy = pos;
  let vx = pos;
  let vy = pos;
  let phase = pos;
  let speed = pos;
  let orbit = pos;
  let px = -1e5;
  let py = -1e5;
  let bursting = false;
  let burstAt = 0;
  let formed = 0;
  let raf = 0;
  let running = false;
  let uploaded = false;
  let lost = false;
  let destroyed = false;
  let frames = 0;
  let slowSince = 0;
  let stuckSince = 0;
  let born = false;
  // El vídeo solo se sube a la tarjeta cuando enseña un fotograma nuevo, no en cada vuelta del dibujo.
  let fresh = true;
  let lastUpload = 0;
  let videoFrame = 0;
  const tracksFrames = isVideo && typeof source.requestVideoFrameCallback === "function";
  function onVideoFrame(): void {
    fresh = true;
    if (!destroyed && isVideo) videoFrame = source.requestVideoFrameCallback(onVideoFrame);
  }
  if (tracksFrames) onVideoFrame();
  // Sin tarjeta gráfica el navegador dibuja por software: se usa desde el principio una versión más ligera.
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const soft = /swiftshader|llvmpipe|software/i.test(String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ""));

  function sourceSize(): [number, number] {
    return isVideo ? [source.videoWidth, source.videoHeight] : [source.naturalWidth, source.naturalHeight];
  }

  function setup(): boolean {
    uniforms.clear();
    program = compile(gl, VERT, FRAG);
    under = compile(gl, UNDER_VERT, UNDER_FRAG);
    if (!program || !under) return false;
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    posBuffer = gl.createBuffer();
    staticBuffer = gl.createBuffer();
    quadBuffer = gl.createBuffer();
    vao = gl.createVertexArray();
    quadVao = gl.createVertexArray();
    gl.bindVertexArray(quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(under, "aCorner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    uploaded = false;
    W = 0; // obliga a rehacer la retícula
    return true;
  }

  /** Encaja la fuente a la altura del lienzo y lleva el centro de la figura al ancla. */
  function fit(): void {
    const [w, h] = sourceSize();
    if (w && h) aspect = w / h;
    const anchor = typeof o.anchorX === "function" ? o.anchorX() : o.anchorX;
    const dw = H * aspect;
    box = { dx: anchor * W - o.focusX * dw, dy: 0, dw, dh: H };
    cx = anchor * W;
    cy = o.centerY * H;
  }

  function layout(): void {
    const w = Math.max(2, canvas.clientWidth);
    const h = Math.max(2, canvas.clientHeight);
    const ratio = soft ? 1 : Math.max(1, Math.min(window.devicePixelRatio || 1, o.maxDpr) * quality);
    const [sw] = sourceSize();
    if (w === cssW && h === cssH && ratio === dpr && W && (sw > 0) === figure > 0) return;
    cssW = w;
    cssH = h;
    dpr = ratio;
    W = canvas.width = Math.round(w * dpr);
    H = canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, W, H);
    fit();

    // Retícula de rombos: filas a media diagonal, alternando medio paso.
    const D = o.step * (soft ? 1.3 : 1) * dpr;
    grid = D;
    const limit = (o.reach * H) ** 2;
    const homes: number[] = [];
    if (sw > 0) {
      for (let j = 0; j * D * 0.5 < H; j++) {
        const y = j * D * 0.5;
        for (let x = (j & 1) * D * 0.5; x < W; x += D) {
          const uu = (x - box.dx) / box.dw;
          if (uu < 0 || uu > 1) continue;
          if ((x - cx) ** 2 + (y - cy) ** 2 > limit) continue;
          homes.push(x, y);
        }
      }
    }
    figure = homes.length / 2;
    const dustCount = figure ? Math.round(Math.min(1800, Math.max(260, figure * 0.016))) : 0;
    n = figure + dustCount;
    pos = new Float32Array(n * 2);
    hx = new Float32Array(n);
    hy = new Float32Array(n);
    vx = new Float32Array(n);
    vy = new Float32Array(n);
    phase = new Float32Array(n);
    speed = new Float32Array(n);
    orbit = new Float32Array(n);
    const fixed = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const isDust = i >= figure;
      const a = Math.random() * TAU;
      phase[i] = Math.random() * TAU;
      if (isDust) {
        // Polvo de diamante: `hx` guarda el radio de su órbita y `hy` su ángulo.
        hx[i] = (0.4 + Math.random() * 0.17) * H;
        hy[i] = a;
        speed[i] = (0.00005 + Math.random() * 0.00011) * (Math.random() < 0.82 ? 1 : -1);
        orbit[i] = (2 + Math.random() * 9) * dpr;
        fixed[i * 6] = -10;
        fixed[i * 6 + 1] = -10;
      } else {
        hx[i] = homes[i * 2] ?? 0;
        hy[i] = homes[i * 2 + 1] ?? 0;
        speed[i] = 0.0011 + Math.random() * 0.0024;
        orbit[i] = (0.15 + Math.random() * 0.4) * dpr;
        fixed[i * 6] = (hx[i]! - box.dx) / box.dw;
        fixed[i * 6 + 1] = (hy[i]! - box.dy) / box.dh;
      }
      if (born || isDust) {
        // Al cambiar de tamaño o de resolución aparecen ya en su sitio: la figura no se deshace.
        pos[i * 2] = isDust ? cx : hx[i]!;
        pos[i * 2 + 1] = isDust ? cy : hy[i]!;
      } else {
        // La primera vez nacen en un anillo alrededor del portal y acuden a su sitio.
        const d = (0.3 + Math.random() * 0.32) * H;
        pos[i * 2] = cx + Math.cos(a) * d;
        pos[i * 2 + 1] = cy + Math.sin(a) * d;
      }
      fixed[i * 6 + 2] = phase[i]!;
      fixed[i * 6 + 3] = speed[i]!;
      fixed[i * 6 + 4] = Math.random();
      fixed[i * 6 + 5] = Math.random();
    }
    if (figure) born = true;
    if (!program) return;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, staticBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, fixed, gl.STATIC_DRAW);
    const aUv = gl.getAttribLocation(program, "aUv");
    const aSeed = gl.getAttribLocation(program, "aSeed");
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(aSeed);
    gl.vertexAttribPointer(aSeed, 4, gl.FLOAT, false, 24, 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  function upload(): void {
    const [w, h] = sourceSize();
    if (!w || !h) return;
    if (isVideo && source.readyState < 2) return;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      uploaded = true;
      fresh = false;
    } catch {
      uploaded = false; // fuente de otro origen: no se puede subir
    }
  }

  function impulse(force: number, swirl: number): void {
    for (let i = 0; i < figure; i++) {
      const dx = pos[i * 2]! - cx;
      const dy = pos[i * 2 + 1]! - cy;
      const d = Math.sqrt(dx * dx + dy * dy) + 1;
      const f = (0.35 + Math.random() * 0.65) * force * dpr;
      vx[i] = vx[i]! + (dx / d) * f - (dy / d) * f * swirl;
      vy[i] = vy[i]! + (dy / d) * f + (dx / d) * f * swirl;
    }
  }

  function eyes(): { at: [number, number, number, number]; on: number; radius: number } {
    const e = o.eyes;
    if (!e) return { at: [-9, -9, -9, -9], on: 0, radius: 1 };
    const time = isVideo ? source.currentTime : e.settleAt;
    const k = smooth(e.onAt, e.settleAt, time);
    const mix = (a: number, b: number) => a + (b - a) * k;
    return {
      at: [mix(e.from[0][0], e.to[0][0]), mix(e.from[0][1], e.to[0][1]), mix(e.from[1][0], e.to[1][0]), mix(e.from[1][1], e.to[1][1])],
      on: smooth(e.onAt - 0.25, e.onAt + 0.45, time) * formed,
      radius: e.radius,
    };
  }

  /** Si la tarjeta no da para más, baja la resolución una vez en lugar de ir a tirones. */
  function watch(now: number, last: number): void {
    frames++;
    if (!o.adaptive || frames < 40) return;
    // Menos de cinco fotogramas por segundo durante tres segundos: mejor una imagen quieta que una animación rota.
    if (now - last > 200) {
      if (!stuckSince) stuckSince = now;
      else if (now - stuckSince > 3000 && (soft || quality <= 0.55)) {
        stuckSince = 0;
        o.onGiveUp?.();
        return;
      }
    } else stuckSince = 0;
    if (soft || quality <= 0.55) return;
    // Con tope de fotogramas el intervalo normal ya es largo: «lento» es bastante más que ese intervalo.
    if (now - last > Math.max(30, gap * 1.6)) {
      if (!slowSince) slowSince = now;
      else if (now - slowSince > 1800) {
        quality = Math.max(0.55, quality * 0.72);
        slowSince = 0;
      }
    } else slowSince = 0;
  }

  let lastFrame = 0;
  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    if (lost || !program || !under) return;
    if (gap && lastFrame && now - lastFrame < gap - 3) return;
    const elapsed = lastFrame ? now - lastFrame : 16.7;
    if (lastFrame) watch(now, lastFrame);
    lastFrame = now;
    layout();
    const playing = isVideo && !source.paused && !source.ended;
    // Si el navegador no avisa de los fotogramas nuevos (o deja de hacerlo), se sube igual, cuatro veces por segundo como poco.
    if (!uploaded || (playing && (!tracksFrames || fresh || now - lastUpload > 250))) {
      upload();
      lastUpload = now;
    }
    if (!uploaded || !n) return;

    // El reloj del movimiento: con `tempo` por debajo de 1 todo gira, late y vuelve más despacio.
    const t = now * o.tempo;
    if (bursting && now - burstAt > 1500 / o.tempo) bursting = false;
    const gathering = !bursting;
    const k = gathering ? 0.06 : 0;
    const drag = gathering ? 0.85 : 0.972;
    const reach = 110 * dpr;
    const reach2 = reach * reach;
    // La física avanza por tiempo: a pocos fotogramas por segundo da varios pasos para no ir a cámara lenta.
    const steps = Math.min(5, Math.max(1, Math.round((elapsed * o.tempo) / 16.7)));
    for (let step = 0; step < steps; step++) {
      formed += ((gathering ? 1 : 0) - formed) * (gathering ? 0.035 : 0.09);
      advance(t, k, drag, reach, reach2);
    }
    // El polvo de diamante gira en su anillo, con un vaivén suave.
    for (let i = figure; i < n; i++) {
      const angle = hy[i]! + t * speed[i]!;
      const r = hx[i]! + Math.sin(t * 0.0007 + phase[i]!) * orbit[i]!;
      pos[i * 2] = cx + Math.cos(angle) * r;
      pos[i * 2 + 1] = cy + Math.sin(angle) * r * 0.96;
    }
    draw(t);
  }

  function advance(now: number, k: number, drag: number, reach: number, reach2: number): void {
    for (let i = 0; i < figure; i++) {
      const turn = now * speed[i]! + phase[i]!;
      const X = pos[i * 2]!;
      const Y = pos[i * 2 + 1]!;
      let ax = (hx[i]! + Math.cos(turn) * orbit[i]! - X) * k;
      let ay = (hy[i]! + Math.sin(turn) * orbit[i]! - Y) * k;
      const dx = X - px;
      const dy = Y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < reach2) {
        const d = Math.sqrt(d2) + 0.01;
        const f = (1 - d / reach) * 2.4 * dpr;
        ax += (dx / d) * f;
        ay += (dy / d) * f;
      }
      vx[i] = (vx[i]! + ax) * drag;
      vy[i] = (vy[i]! + ay) * drag;
      pos[i * 2] = X + vx[i]!;
      pos[i * 2 + 1] = Y + vy[i]!;
    }
  }

  function draw(now: number): void {
    if (!program || !under) return;
    const eye = eyes();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);

    if (o.underlay > 0) {
      gl.useProgram(under);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1i(u(under, "uSrc"), 0);
      gl.uniform2f(u(under, "uRes"), W, H);
      gl.uniform4f(u(under, "uBox"), box.dx, box.dy, box.dw, box.dh);
      gl.uniform1f(u(under, "uAmount"), o.underlay * formed);
      gl.uniform1f(u(under, "uAspect"), aspect);
      gl.uniform4f(u(under, "uEyes"), eye.at[0], eye.at[1], eye.at[2], eye.at[3]);
      gl.uniform1f(u(under, "uEyeOn"), eye.on);
      gl.uniform1f(u(under, "uEyeRadius"), eye.radius);
      gl.uniform1f(u(under, "uPulse"), 0.7 + 0.3 * Math.sin(now * 0.0041));
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.useProgram(program);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform1i(u(program, "uSrc"), 0);
    gl.uniform2f(u(program, "uRes"), W, H);
    gl.uniform2f(u(program, "uCenter"), cx, cy);
    gl.uniform1f(u(program, "uTime"), now);
    gl.uniform1f(u(program, "uFormed"), formed);
    gl.uniform1f(u(program, "uSprite"), grid / 0.78);
    gl.uniform1f(u(program, "uThreshold"), o.threshold);
    gl.uniform1f(u(program, "uAspect"), aspect);
    gl.uniform4f(u(program, "uEyes"), eye.at[0], eye.at[1], eye.at[2], eye.at[3]);
    gl.uniform1f(u(program, "uEyeOn"), eye.on);
    gl.uniform1f(u(program, "uEyeRadius"), eye.radius);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.bindVertexArray(null);
  }

  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
  };
  const onRestored = () => {
    lost = !setup();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  if (!setup()) return null;

  return {
    burst() {
      if (bursting) return;
      bursting = true;
      burstAt = performance.now();
      impulse(6, 0.9);
    },
    pulse() {
      if (!bursting) impulse(1.6, 0.35);
    },
    point(clientX, clientY = 0) {
      if (clientX === null) {
        px = py = -1e5;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      px = ((clientX - rect.left) / rect.width) * W;
      py = ((clientY - rect.top) / rect.height) * H;
    },
    start() {
      if (running || destroyed) return;
      running = true;
      lastFrame = 0;
      slowSince = 0;
      stuckSince = 0;
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    ready: () => uploaded && n > 0,
    destroy() {
      destroyed = true;
      running = false;
      cancelAnimationFrame(raf);
      if (tracksFrames && isVideo) source.cancelVideoFrameCallback(videoFrame);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      // No se pierde el contexto a propósito: el mismo lienzo puede volver a montarse (React lo hace en desarrollo).
      gl.deleteProgram(program);
      gl.deleteProgram(under);
      gl.deleteTexture(texture);
      gl.deleteBuffer(posBuffer);
      gl.deleteBuffer(staticBuffer);
      gl.deleteBuffer(quadBuffer);
      gl.deleteVertexArray(vao);
      gl.deleteVertexArray(quadVao);
      program = under = null;
    },
  };
}
