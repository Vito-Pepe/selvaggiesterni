// Il passaggio nel buco nero, tra le coordinate giuste e la wiki. Sulla pagina si apre un buco
// nero che piega la luce di quello che c'è dietro (il cielo stellato, gli esagoni, la leva), la
// telecamera si avvicina e ci entra; tutto diventa bianco e dal bianco, in un secondo e mezzo,
// compare la wiki.
//
// Il buco nero è disegnato dalla scheda grafica (WebGL) sopra una "fotografia" della pagina, che
// chi chiama ridisegna su una tela (il browser non sa fotografare la pagina da solo). Per ogni
// punto dello schermo si calcola da dove arriva davvero la luce, con l'equazione delle lenti
// gravitazionali (b = θ − θE²/θ): attorno al disco nero l'immagine si piega e forma l'anello di
// Einstein. Senza WebGL c'è un disco nero che si allarga; con "riduci movimento" solo il bianco.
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

  // Raggi in altezze dello schermo: ombra del buco (RS) e anello di Einstein (RE), a buco aperto
  const FRAMMENTO = `
precision highp float;
uniform sampler2D u_img;
uniform vec2 u_ris;
uniform vec2 u_centro;
uniform float u_ap;
uniform float u_zoom;
uniform float u_buio;

void main() {
  vec2 th = (gl_FragCoord.xy - u_centro) / u_ris.y;
  float r = length(th);
  // Avvicinandosi, il buco occupa sempre più cielo: crescono l'ombra e la zona di luce piegata
  float RS = 0.07 * u_ap * u_zoom;
  float RE = 0.13 * u_ap * u_zoom;
  vec3 col = vec3(0.0);
  if (r > RS) {
    // Da dove arriva la luce che vediamo in th (lente gravitazionale)
    vec2 b = th * (1.0 - RE * RE / (r * r + 1e-7));
    vec2 tex = (u_centro + b * u_ris.y) / u_ris;
    // Fuori dalla pagina: la pagina ripetuta a specchio
    tex = 1.0 - abs(1.0 - mod(tex, 2.0));
    col = texture2D(u_img, tex).rgb;
    // L'anello sottile della luce che gira attorno al buco (sfera dei fotoni)
    float anello = exp(-pow((r - RS) / (0.003 + 0.05 * RS), 2.0));
    col += vec3(0.82, 0.76, 1.0) * anello * 0.5 * u_ap;
    col *= smoothstep(RS, RS * 1.04, r);
  }
  col *= 1.0 - u_buio;
  gl_FragColor = vec4(col, 1.0);
}`;

  // Al massimo 1,5 pixel per punto: basta per l'effetto e non affatica il telefono
  const scalaTela = () => Math.min(window.devicePixelRatio || 1, 1.5);

  // Prepara il disegno sulla tela, con l'immagine da piegare; null se WebGL non c'è
  function scena(tela, immagine) {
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
    // L'immagine della pagina (dimensioni qualsiasi: niente mipmap, bordi bloccati)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, immagine);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const u = Object.fromEntries(["u_img", "u_ris", "u_centro", "u_ap", "u_zoom", "u_buio"].map((n) => [n, gl.getUniformLocation(prog, n)]));
    gl.uniform1i(u.u_img, 0);

    return {
      // centro in punti CSS dall'alto a sinistra
      disegna(ap, zoom, buio, centro) {
        const s = scalaTela();
        const w = Math.round(tela.clientWidth * s);
        const hh = Math.round(tela.clientHeight * s);
        if (tela.width !== w || tela.height !== hh) {
          tela.width = w;
          tela.height = hh;
        }
        gl.viewport(0, 0, tela.width, tela.height);
        gl.uniform2f(u.u_ris, tela.width, tela.height);
        gl.uniform2f(u.u_centro, centro.x * s, tela.height - centro.y * s);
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
      // Prima piano, poi sempre più in fretta, fino a coprire tutto lo schermo
      zoom: Math.pow(14, s * s),
      buio: limita((t - 2.15) / 0.25),
    };
  }

  function riduciMovimento() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  // La fotografia della pagina: dipingi(ctx, w, h) la ridisegna in punti CSS
  function fotografia(dipingi) {
    const s = scalaTela();
    const w = window.innerWidth;
    const hh = window.innerHeight;
    const tela = document.createElement("canvas");
    tela.width = Math.round(w * s);
    tela.height = Math.round(hh * s);
    const ctx = tela.getContext("2d");
    ctx.setTransform(s, 0, 0, s, 0, 0);
    dipingi(ctx, w, hh);
    return tela;
  }

  // Dal buco nero al bianco: risolve quando lo schermo è tutto bianco.
  // dipingi(ctx, w, h): ridisegna la pagina; centro: { x, y } in punti CSS (dove si apre il buco)
  function attraversa({ dipingi, centro } = {}) {
    return new Promise((fatto) => {
      const bianco = h("div", { class: "velo-bianco", "aria-hidden": "true" });
      document.body.append(bianco);
      const accendi = (dopo) => {
        requestAnimationFrame(() => bianco.classList.add("acceso"));
        setTimeout(fatto, dopo);
      };
      if (riduciMovimento()) return accendi(350);

      const dove = centro || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const tela = h("canvas", { class: "buco-nero", "aria-hidden": "true" });
      document.body.insertBefore(tela, bianco);
      let sc = null;
      try {
        sc = dipingi ? scena(tela, fotografia(dipingi)) : null;
      } catch {
        sc = null;
      }
      if (!sc) {
        // Senza WebGL: un disco nero che si allarga fino a coprire tutto
        tela.remove();
        const disco = h("div", { class: "buco-nero-semplice", "aria-hidden": "true" });
        disco.style.left = `${dove.x}px`;
        disco.style.top = `${dove.y}px`;
        document.body.insertBefore(disco, bianco);
        requestAnimationFrame(() => disco.classList.add("aperto"));
        setTimeout(() => accendi(350), (BIANCO - 0.3) * 1000);
        setTimeout(() => disco.remove(), (FINE + 0.4) * 1000);
        return;
      }
      let inizio = null;
      const passo = () => {
        const ora = performance.now();
        if (inizio == null) {
          inizio = ora;
          tela.classList.add("visibile");
        }
        const t = (ora - inizio) / 1000;
        const m = momento(t);
        sc.disegna(m.ap, m.zoom, m.buio, dove);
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

  window.SE.buconero = { attraversa, schiarisci, scena, momento, fotografia };
})();
