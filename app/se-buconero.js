// Il passaggio nel buco nero, tra le coordinate giuste e la wiki. Si apre un buco nero in mezzo
// a un campo di schegge di cristallo viola, la telecamera si avvicina e ci entra; tutto diventa
// bianco e dal bianco, in un secondo e mezzo, compare la wiki.
//
// Il buco nero è disegnato dalla scheda grafica (WebGL): per ogni punto dello schermo si calcola
// da dove arriva davvero la luce, con l'equazione delle lenti gravitazionali (b = θ − θE²/θ):
// vicino al buco la luce del cielo dietro si piega e forma l'anello e il vortice attorno al disco
// nero. Senza WebGL c'è un disco nero che si allarga; con "riduci movimento" solo il bianco.
(function () {
  "use strict";
  const { h } = window.SE;

  // Durate in secondi
  const APERTURA = 1.0; // il buco si apre
  const INIZIO_TUFFO = 0.9; // la telecamera comincia ad avvicinarsi
  const TUFFO = 1.5; // e in questo tempo ci entra
  const BIANCO = 2.45; // da qui lo schermo diventa bianco (0,3 s)
  const FINE = 2.8;

  const VERTICE = "attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }";

  const FRAMMENTO = `
precision highp float;
uniform vec2 u_ris;
uniform float u_t;
uniform float u_ap;
uniform float u_zoom;
uniform float u_buio;

vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// Celle di Voronoi: distanza dal bordo (F2 - F1), id e centro della cella
vec4 celle(vec2 x, out vec2 centro) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float d1 = 8.0;
  float d2 = 8.0;
  vec2 id = vec2(0.0);
  vec2 c = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = h2(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = n + g; c = n + g + o; }
      else if (d < d2) { d2 = d; }
    }
  }
  centro = c;
  return vec4(sqrt(d2) - sqrt(d1), id, 0.0);
}

// Uno strato di schegge di cristallo: ogni scheggia ha due facce (una più in luce, una più in
// ombra) con la luce che scorre, e bordi chiari sottili
vec4 schegge(vec2 q, float densita, float seme) {
  vec2 centro;
  vec4 v = celle(q, centro);
  vec2 id = v.yz + seme;
  if (h1(id) > densita || v.x < 0.05) return vec4(0.0);
  vec2 rel = q - centro;
  vec2 dir = normalize(h2(id * 1.7) - 0.5);
  vec2 taglio = normalize(h2(id * 2.3 + 4.1) - 0.5);
  float faccia = step(0.0, dot(rel, taglio));
  float luce = clamp(0.35 + 0.8 * dot(rel, dir) + 0.3 * faccia, 0.0, 1.0);
  vec3 scuro = vec3(0.16, 0.12, 0.28);
  vec3 chiaro = vec3(0.70, 0.62, 0.90);
  vec3 col = mix(scuro, chiaro, luce * (0.5 + 0.5 * h1(id * 3.1)));
  // Lo spigolo tra le due facce e i bordi prendono la luce
  float spigolo = smoothstep(0.03, 0.0, abs(dot(rel, taglio))) * step(dot(rel, -dir), 0.2);
  col = mix(col, vec3(0.93, 0.9, 1.0), max(smoothstep(0.085, 0.05, v.x) * 0.6, spigolo * 0.5));
  return vec4(col, 1.0);
}

// Il cielo dietro il buco: spazio viola scuro, un velo verde-azzurro, stelle e schegge
vec3 cielo(vec2 p) {
  float velo = 0.5 + 0.5 * sin(p.x * 1.3 + sin(p.y * 1.1)) * cos(p.y * 1.5 - p.x * 0.7);
  vec3 col = mix(vec3(0.025, 0.02, 0.06), vec3(0.13, 0.21, 0.22), 0.5 * velo);
  col = mix(col, vec3(0.24, 0.07, 0.30), 0.4 * smoothstep(0.2, 1.0, sin(p.x * 0.8 + p.y * 0.5)));
  vec2 s = p * 90.0;
  vec2 si = floor(s);
  float st = h1(si);
  if (st > 0.975) {
    float b = smoothstep(0.14, 0.0, length(fract(s) - 0.5 - (h2(si) - 0.5) * 0.6));
    col += vec3(0.95, 0.9, 1.0) * b * (st - 0.975) * 40.0;
  }
  vec4 lontane = schegge(p * 14.0, 0.42, 3.0);
  col = mix(col, lontane.rgb * 0.75, lontane.a);
  vec4 vicine = schegge(p * 7.5 + vec2(5.3, 1.7), 0.36, 11.0);
  col = mix(col, vicine.rgb, vicine.a);
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_ris) / u_ris.y;
  vec2 th = uv / u_zoom;
  float r = length(th);
  float RE = 0.21 * u_ap;
  float RS = 0.125 * u_ap;
  vec3 col = vec3(0.0);
  if (r > RS) {
    // Da dove arriva la luce che vediamo in th (lente gravitazionale)
    vec2 b = th * (1.0 - RE * RE / (r * r + 1e-6));
    // Vicino al buco la luce gira attorno al disco: un vortice che cresce verso il centro
    float giro = min(0.9 * u_ap * RE * RE / (r * r + 1e-4), 7.0) + 0.12 * u_t;
    float cs = cos(giro);
    float sn = sin(giro);
    b = mat2(cs, -sn, sn, cs) * b;
    col = cielo(b * 1.6 + vec2(0.35, -0.2) + vec2(0.03, 0.015) * u_t);
    // Anello di luce sulla sfera dei fotoni e bordo morbido dell'ombra
    float anello = exp(-pow((r - RS) / (0.006 + 0.03 * RS), 2.0));
    col += vec3(0.78, 0.68, 1.0) * anello * 0.7 * u_ap;
    col *= smoothstep(RS, RS * 1.05, r);
  }
  col *= 1.0 - u_buio;
  gl_FragColor = vec4(col, 1.0);
}`;

  // Prepara il disegno sulla tela; null se WebGL non c'è
  function scena(tela) {
    const gl = tela.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) return null;
    const shader = (tipo, testo) => {
      const sh = gl.createShader(tipo);
      gl.shaderSource(sh, testo);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || "shader");
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERTICE));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAMMENTO));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "programma");
    gl.useProgram(prog);
    // Un triangolo che copre tutto lo schermo
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const u = Object.fromEntries(["u_ris", "u_t", "u_ap", "u_zoom", "u_buio"].map((n) => [n, gl.getUniformLocation(prog, n)]));

    const misura = () => {
      // Al massimo 1,5 pixel per punto: basta per l'effetto e non affatica il telefono
      const scala = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.round(tela.clientWidth * scala);
      const hh = Math.round(tela.clientHeight * scala);
      if (tela.width !== w || tela.height !== hh) {
        tela.width = w;
        tela.height = hh;
      }
      gl.viewport(0, 0, tela.width, tela.height);
    };
    return {
      disegna(t, ap, zoom, buio) {
        misura();
        gl.uniform2f(u.u_ris, tela.width, tela.height);
        gl.uniform1f(u.u_t, t);
        gl.uniform1f(u.u_ap, ap);
        gl.uniform1f(u.u_zoom, zoom);
        gl.uniform1f(u.u_buio, buio);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }

  const limita = (x) => Math.max(0, Math.min(1, x));
  const dolce = (x) => 1 - Math.pow(1 - limita(x), 3);

  // Valori del buco nero al secondo t
  function momento(t) {
    const s = limita((t - INIZIO_TUFFO) / TUFFO);
    return {
      ap: dolce(t / APERTURA),
      // Prima piano, poi sempre più in fretta: a 9x il disco nero copre tutto lo schermo
      zoom: Math.pow(9, s * s),
      buio: limita((t - 2.1) / 0.25),
    };
  }

  function riduciMovimento() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  // Il velo bianco: si accende alla fine del tuffo e si spegne quando la wiki è pronta
  function velo() {
    const v = h("div", { class: "velo-bianco", "aria-hidden": "true" });
    document.body.append(v);
    return v;
  }

  // Dal buco nero al bianco: risolve quando lo schermo è tutto bianco
  function attraversa() {
    return new Promise((fatto) => {
      const bianco = velo();
      const accendi = (dopo) => {
        requestAnimationFrame(() => bianco.classList.add("acceso"));
        setTimeout(fatto, dopo);
      };
      if (riduciMovimento()) return accendi(350);

      const tela = h("canvas", { class: "buco-nero", "aria-hidden": "true" });
      document.body.insertBefore(tela, bianco);
      let sc = null;
      try {
        sc = scena(tela);
      } catch {
        sc = null;
      }
      if (!sc) {
        // Senza WebGL: un disco nero con l'alone viola che si allarga fino a coprire tutto
        tela.remove();
        const disco = h("div", { class: "buco-nero-semplice", "aria-hidden": "true" });
        document.body.insertBefore(disco, bianco);
        requestAnimationFrame(() => disco.classList.add("aperto"));
        setTimeout(() => accendi(350), (BIANCO - 0.3) * 1000);
        setTimeout(() => disco.remove(), (FINE + 0.4) * 1000);
        return;
      }
      requestAnimationFrame(() => tela.classList.add("visibile"));
      let inizio = null;
      const passo = (ora) => {
        if (inizio == null) inizio = ora;
        const t = (ora - inizio) / 1000;
        const m = momento(t);
        sc.disegna(t, m.ap, m.zoom, m.buio);
        if (t >= BIANCO && !bianco.classList.contains("acceso")) bianco.classList.add("acceso");
        if (t >= FINE) {
          tela.remove();
          fatto();
          return;
        }
        requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    });
  }

  // Dal bianco alla wiki, in un secondo e mezzo (se il velo c'è)
  function schiarisci() {
    const v = document.querySelector(".velo-bianco");
    if (!v) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        v.classList.add("via");
        setTimeout(() => v.remove(), 1700);
      }),
    );
  }

  window.SE.buconero = { attraversa, schiarisci, scena, momento };
})();
