// Schermata d'ingresso: per entrare nella wiki si inseriscono le coordinate dell'Occhio
// dell'universo, disegnandole con il dito sui vertici di un esagono (come lo sblocco a sequenza
// dei telefoni). Ogni coordinata è un tratto solo: conta quali vertici sono collegati, non da dove
// si parte.
//
// L'esagono sta su una console come quella della Vessel nel gioco: un prisma di pietra a tre
// facce su un piedistallo, con un esagono incassato su ogni faccia. Finito un tratto, il prisma
// gira di 120° e mostra la faccia dopo (dopo la terza torna alla prima); trascinando il dito
// sulla pietra, fuori dai vertici, gira a mano. Il prisma è in 3D con i CSS; le facce sono tele
// disegnate qui, così la "fotografia" per il buco nero è uguale a quello che si vede.
//
// Per scelta dell'utente non c'è nessuna scritta né nessun segno di giusto o sbagliato: la
// console e una leva di vetro da portare in cima. Si chiedono a ogni apertura dell'app
// (sessionStorage): ricaricando la pagina nella stessa apertura non si richiedono.
//
// È un gioco, non una protezione: chi può aprire l'app è già nella tailnet (o ha ricevuto il
// dispositivo condiviso). Nell'app la soluzione non sta in chiaro, ma solo come impronta (in
// chiaro c'è solo in test/coordinate.test.js, che controlla l'impronta).
(function () {
  "use strict";
  const { h } = window.SE;

  // Vertici di un esagono con le punte a destra e a sinistra, in senso orario dall'alto a sinistra
  const R = 100;
  const H = (R * Math.sqrt(3)) / 2;
  const VERTICI = [
    [-R / 2, -H], // 0 alto-sinistra
    [R / 2, -H], // 1 alto-destra
    [R, 0], // 2 destra
    [R / 2, H], // 3 basso-destra
    [-R / 2, H], // 4 basso-sinistra
    [-R, 0], // 5 sinistra
  ];
  // Quanto vicino a un vertice deve passare il dito (in unità dell'esagono, che ha raggio 100)
  const PRESA = 40;
  // Impronta (FNV-1a) delle tre coordinate giuste, scritte come lati ordinati ("0-3,1-2|...")
  const IMPRONTA = "074370aa";
  const CHIAVE = "se-coordinate-ok";
  // Il prisma: quanto dura un giro, quanto aspetta dopo un tratto, quanto trascinare per girarlo
  const GIRO_MS = 1300;
  const PAUSA_GIRO_MS = 450;
  const TRASCINA_PX = 40;

  function impronta(testo) {
    let x = 0x811c9dc5;
    for (const c of testo) {
      x ^= c.codePointAt(0);
      x = Math.imul(x, 0x01000193) >>> 0;
    }
    return x.toString(16).padStart(8, "0");
  }

  // Lati di un tratto, senza verso e senza ripetizioni: "0-3,1-2"
  function codice(lati) {
    return [...new Set(lati.map(([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`)))].sort().join(",");
  }

  // Quale faccia è davanti dopo n giri (in avanti positivi, indietro negativi)
  const davanti = (giri) => ((giri % 3) + 3) % 3;

  // Quanto è in ombra una faccia girata di gradi rispetto a chi guarda (0 davanti, 0,8 di lato)
  const ombra = (gradi) => Math.max(0, Math.min(0.8, 0.8 * (1 - Math.cos((gradi * Math.PI) / 180))));

  function giaEntrato() {
    try {
      return sessionStorage.getItem(CHIAVE) === "1";
    } catch {
      return false;
    }
  }

  function ricorda() {
    try {
      sessionStorage.setItem(CHIAVE, "1");
    } catch {
      // senza memoria si richiedono alla prossima apertura
    }
  }

  function riduciMovimento() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  // --- Disegno della console (tele 2D) ---

  const colore = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  // "#rrggbb" con trasparenza
  function rgba(hex, a) {
    const n = parseInt(hex.replace("#", ""), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const scalaTela = () => Math.min(window.devicePixelRatio || 1, 3);

  function tela(w, hh, scala) {
    const t = document.createElement("canvas");
    t.width = Math.max(1, Math.round(w * scala));
    t.height = Math.max(1, Math.round(hh * scala));
    const c = t.getContext("2d");
    c.setTransform(scala, 0, 0, scala, 0, 0);
    return [t, c];
  }

  // Misure della console in punti CSS, dalla larghezza W di una faccia. La telecamera sta davanti,
  // un po' più in alto della cima (alto) e a distanza P: la faccia davanti resta piatta (sta sul
  // piano dello schermo), la cima e il piedistallo si vedono in prospettiva.
  function geometria(W) {
    const Hf = Math.round(W * 1.25); // altezza delle facce
    const a = W / (2 * Math.sqrt(3)); // distanza delle facce dall'asse (apotema del triangolo)
    const k = (W * 0.34) / R; // scala dell'esagono (raggio 100 → 0,34 W)
    const P = W * 6;
    const alto = W * 0.65;
    const T = Math.ceil(alto * (1 - P / (P + 3 * a))) + 6; // spazio sopra per la cima
    const raggio = W * 0.64; // piedistallo: raggio e altezza del bordo
    const fascia = W * 0.09;
    // Un cerchio sul piano del piedistallo (centrato sull'asse del prisma, alla profondità -a),
    // visto dalla telecamera: un'ellisse (cx, cy, rx, ry) in punti della console
    const oy = T - alto;
    const yPiano = T + Hf;
    const cerchio = (r, giu = 0) => {
      const y = (z) => oy + (yPiano + giu - oy) * (P / (P - z));
      const davanti = y(r - a);
      const dietro = y(-r - a);
      return { cy: (davanti + dietro) / 2, rx: r * (P / (P + a)), ry: (davanti - dietro) / 2 };
    };
    const piano = cerchio(raggio);
    const sotto = cerchio(raggio, fascia);
    const Wc = Math.ceil(piano.rx * 2 + 4);
    const sopraPiede = Math.floor(piano.cy - piano.ry - 3);
    const altPiede = Math.ceil(sotto.cy + sotto.ry + 4 - sopraPiede);
    return { W, Hf, a, k, cx: W / 2, cy: Hf * 0.38, P, alto, T, raggio, fascia, cerchio, Wc, sx: (Wc - W) / 2, sopraPiede, altPiede, altezza: sopraPiede + altPiede };
  }

  const nodo = (g, i) => [g.cx + VERTICI[i][0] * g.k, g.cy + VERTICI[i][1] * g.k];

  function esagonino(c, x, y, r) {
    c.beginPath();
    for (let j = 0; j < 6; j++) {
      const t = (Math.PI / 3) * j;
      const px = x + r * Math.cos(t);
      const py = y + r * Math.sin(t);
      if (j) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.closePath();
  }

  // Un solco inciso nella pietra: ombra dentro, luce sul bordo di sotto
  function inciso(c, traccia, largh) {
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = "rgba(255,240,220,0.16)";
    c.lineWidth = largh * 0.8;
    c.translate(0, largh * 0.6);
    traccia();
    c.stroke();
    c.restore();
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = "rgba(0,0,0,0.42)";
    c.lineWidth = largh;
    traccia();
    c.stroke();
    c.restore();
  }

  // Granelli della pietra dentro un'area
  function grana(c, w, hh, a, densita) {
    const n = Math.round((w * hh) / densita);
    for (let i = 0; i < n; i++) {
      const x = a() * w;
      const y = a() * hh;
      const lato = 0.5 + a() * 1.1;
      c.fillStyle = a() < 0.45 ? `rgba(255,245,230,${0.03 + a() * 0.07})` : `rgba(0,0,0,${0.04 + a() * 0.1})`;
      c.fillRect(x, y, lato, lato);
    }
  }

  // L'incavo: l'esagono, il collo che scende e la fessura in basso
  function sagoma(c, g) {
    const k = g.k;
    const yb = g.cy + H * k;
    const collo = 16 * k;
    const ys = yb + 52 * k;
    const fl = 80 * k;
    const fh = 22 * k;
    const v = VERTICI.map((_, i) => nodo(g, i));
    c.beginPath();
    c.moveTo(...v[0]);
    c.lineTo(...v[1]);
    c.lineTo(...v[2]);
    c.lineTo(...v[3]);
    c.lineTo(g.cx + collo, yb);
    c.lineTo(g.cx + collo, ys);
    c.lineTo(g.cx + fl, ys);
    c.lineTo(g.cx + fl, ys + fh);
    c.lineTo(g.cx - fl, ys + fh);
    c.lineTo(g.cx - fl, ys);
    c.lineTo(g.cx - collo, ys);
    c.lineTo(g.cx - collo, yb);
    c.lineTo(...v[4]);
    c.lineTo(...v[5]);
    c.closePath();
  }

  // Il fondo di una faccia (pietra, cornice, incavo, solchi): non cambia, si disegna una volta
  function fondoFaccia(g, scala, seme) {
    const [t, c] = tela(g.W, g.Hf, scala);
    const a = window.SE.cielo.casuale(seme);
    const { W, Hf, k } = g;
    const chiara = colore("--pietra-chiara");
    const pietra = colore("--pietra");
    const scura = colore("--pietra-scura");
    const solco = colore("--solco");
    const luce = colore("--luce-nomai");

    let gr = c.createLinearGradient(0, 0, 0, Hf);
    gr.addColorStop(0, chiara);
    gr.addColorStop(0.55, pietra);
    gr.addColorStop(1, scura);
    c.fillStyle = gr;
    c.fillRect(0, 0, W, Hf);
    // Ai lati più scura: la luce viene da davanti
    gr = c.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, "rgba(0,0,0,0.28)");
    gr.addColorStop(0.13, "rgba(0,0,0,0)");
    gr.addColorStop(0.87, "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(0,0,0,0.32)");
    c.fillStyle = gr;
    c.fillRect(0, 0, W, Hf);
    grana(c, W, Hf, a, 5);
    // Venature
    for (let i = 0; i < 7; i++) {
      const y0 = a() * Hf;
      c.strokeStyle = `rgba(0,0,0,${0.03 + a() * 0.04})`;
      c.lineWidth = 0.8 + a() * 2.2;
      c.beginPath();
      c.moveTo(0, y0);
      for (let x = 0; x <= W; x += W / 6) c.lineTo(x, y0 + (a() - 0.5) * 6);
      c.stroke();
    }
    // Spigoli smussati: luce in alto e a sinistra, ombra in basso e a destra
    c.lineWidth = 2;
    c.strokeStyle = "rgba(255,240,220,0.30)";
    c.beginPath();
    c.moveTo(0, 1);
    c.lineTo(W, 1);
    c.moveTo(1, 0);
    c.lineTo(1, Hf);
    c.stroke();
    c.strokeStyle = "rgba(0,0,0,0.45)";
    c.beginPath();
    c.moveTo(0, Hf - 1);
    c.lineTo(W, Hf - 1);
    c.moveTo(W - 1, 0);
    c.lineTo(W - 1, Hf);
    c.stroke();

    // Cornice incisa e motivi nomai (linee con i tondini alle estremità)
    const m = W * 0.05;
    inciso(c, () => {
      c.beginPath();
      c.roundRect(m, m, W - 2 * m, Hf - 2 * m, 6);
    }, 1.6);
    const top = m + W * 0.045;
    const fili = [
      [[m + W * 0.07, top], [W * 0.38, top], [W * 0.43, top + W * 0.04]],
      [[W - m - W * 0.07, top], [W * 0.62, top], [W * 0.57, top + W * 0.04]],
      [[m + W * 0.045, Hf * 0.3], [m + W * 0.045, Hf * 0.7]],
      [[W - m - W * 0.045, Hf * 0.3], [W - m - W * 0.045, Hf * 0.7]],
    ];
    for (const f of fili) {
      inciso(c, () => {
        c.beginPath();
        f.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
      }, 1.3);
      for (const p of [f[0], f[f.length - 1]]) {
        inciso(c, () => {
          c.beginPath();
          c.arc(p[0], p[1], 2.4, 0, Math.PI * 2);
        }, 1.1);
      }
    }

    // L'incavo: dentro la pietra più chiara, con i solchi dei triangoli
    c.save();
    sagoma(c, g);
    c.clip();
    gr = c.createLinearGradient(0, g.cy - H * k, 0, g.cy + H * k + 80 * k);
    gr.addColorStop(0, chiara);
    gr.addColorStop(1, pietra);
    c.fillStyle = gr;
    c.fillRect(0, 0, W, Hf);
    grana(c, W, Hf, a, 9);
    // Ombra del bordo in alto: l'incavo è più in basso della lastra
    gr = c.createLinearGradient(0, g.cy - H * k, 0, g.cy - H * k + 26 * k);
    gr.addColorStop(0, "rgba(0,0,0,0.35)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = gr;
    c.fillRect(0, 0, W, Hf);
    c.restore();
    for (const [x, y] of [[0, 3], [1, 4], [2, 5]]) {
      inciso(c, () => {
        c.beginPath();
        c.moveTo(...nodo(g, x));
        c.lineTo(...nodo(g, y));
      }, 1.7 * k);
    }
    // Il canale scuro lungo il bordo dell'incavo, con un filo di luce
    c.save();
    c.lineJoin = "round";
    c.lineCap = "round";
    sagoma(c, g);
    c.strokeStyle = rgba(solco, 1);
    c.lineWidth = 17 * k;
    c.stroke();
    c.restore();
    c.save();
    sagoma(c, g);
    c.strokeStyle = rgba(luce, 0.12);
    c.lineWidth = 4 * k;
    c.stroke();
    c.restore();
    return t;
  }

  // Un tubo di luce tra due punti (i lati disegnati)
  function tubo(c, g, da, a, forza) {
    const luce = colore("--luce-nomai");
    const centro = colore("--luce-nomai-centro");
    c.lineCap = "round";
    for (const [largh, alfa, col] of [[40, 0.1, luce], [25, 0.2, luce], [13, 0.55, luce], [5.5, 1, centro]]) {
      c.strokeStyle = rgba(col, alfa * forza);
      c.lineWidth = largh * g.k;
      c.beginPath();
      c.moveTo(...da);
      c.lineTo(...a);
      c.stroke();
    }
  }

  function bottone(c, g, [x, y], acceso) {
    const r = 15 * g.k;
    if (acceso) {
      const luce = colore("--luce-nomai");
      const centro = colore("--luce-nomai-centro");
      const alone = c.createRadialGradient(x, y, 0, x, y, r * 2.6);
      alone.addColorStop(0, rgba(luce, 0.55));
      alone.addColorStop(1, rgba(luce, 0));
      c.fillStyle = alone;
      c.beginPath();
      c.arc(x, y, r * 2.6, 0, Math.PI * 2);
      c.fill();
      esagonino(c, x, y, r);
      c.fillStyle = rgba(luce, 0.45);
      c.fill();
      c.strokeStyle = centro;
      c.lineWidth = 2.6 * g.k;
      c.stroke();
      esagonino(c, x, y, r * 0.45);
      c.fillStyle = rgba(centro, 0.9);
      c.fill();
    } else {
      const corpo = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
      corpo.addColorStop(0, colore("--bronzo-chiaro"));
      corpo.addColorStop(1, colore("--bronzo"));
      esagonino(c, x, y, r);
      c.fillStyle = corpo;
      c.fill();
      c.strokeStyle = colore("--solco");
      c.lineWidth = 1.6 * g.k;
      c.stroke();
      esagonino(c, x, y, r * 0.5);
      c.fillStyle = "rgba(0,0,0,0.35)";
      c.fill();
    }
  }

  // Una faccia com'è adesso: fondo, lati accesi, il tratto che segue il dito, i vertici
  function dipingiFaccia(c, g, fondo, f) {
    c.clearRect(0, 0, g.W, g.Hf);
    c.drawImage(fondo, 0, 0, g.W, g.Hf);
    for (const [x, y] of f.lati) tubo(c, g, nodo(g, x), nodo(g, y), 1);
    if (f.ultimo != null && f.puntatore) tubo(c, g, nodo(g, f.ultimo), f.puntatore, 0.6);
    const accesi = new Set([...f.lati.flat(), ...(f.percorso || [])]);
    VERTICI.forEach((_, i) => bottone(c, g, nodo(g, i), accesi.has(i)));
    if (f.ultimo != null && f.puntatore) {
      // Dove sta il dito, una pallina di luce
      const [x, y] = f.puntatore;
      const r = 15 * g.k;
      const p = c.createRadialGradient(x, y, 0, x, y, r * 1.7);
      p.addColorStop(0, colore("--luce-nomai-centro"));
      p.addColorStop(0.3, rgba(colore("--luce-nomai-centro"), 0.9));
      p.addColorStop(0.55, rgba(colore("--luce-nomai"), 0.45));
      p.addColorStop(1, rgba(colore("--luce-nomai"), 0));
      c.fillStyle = p;
      c.beginPath();
      c.arc(x, y, r * 1.7, 0, Math.PI * 2);
      c.fill();
    }
  }

  // La cima del prisma: un triangolo di pietra (base davanti, punta dietro)
  function dipingiCima(c, g) {
    const a = window.SE.cielo.casuale(7);
    const { W } = g;
    const alt = 3 * g.a;
    c.clearRect(0, 0, W, alt);
    c.save();
    c.beginPath();
    c.moveTo(0, alt);
    c.lineTo(W, alt);
    c.lineTo(W / 2, 0);
    c.closePath();
    c.clip();
    const gr = c.createLinearGradient(0, alt, 0, 0);
    gr.addColorStop(0, colore("--pietra-chiara"));
    gr.addColorStop(1, colore("--pietra"));
    c.fillStyle = gr;
    c.fillRect(0, 0, W, alt);
    grana(c, W, alt, a, 5);
    // Spigolo davanti e un anello inciso al centro
    c.strokeStyle = "rgba(255,240,220,0.35)";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, alt - 1);
    c.lineTo(W, alt - 1);
    c.stroke();
    inciso(c, () => {
      c.beginPath();
      c.arc(W / 2, alt - g.a, g.a * 0.42, 0, Math.PI * 2);
    }, 2);
    c.restore();
  }

  // Il piedistallo rotondo su cui sta il prisma (disegnato in prospettiva, come lo vede la telecamera)
  function dipingiPiede(c, g) {
    const w = g.Wc;
    const cx = w / 2;
    const su = -g.sopraPiede; // da punti della console a punti della tela
    c.clearRect(0, 0, w, g.altPiede);
    const metallo = colore("--metallo");
    const metalloChiaro = colore("--metallo-chiaro");
    const sopra = g.cerchio(g.raggio);
    const sotto = g.cerchio(g.raggio, g.fascia);
    // Il bordo (cilindro): mezza ellisse di sotto, mezza di sopra
    c.beginPath();
    c.ellipse(cx, sotto.cy + su, sotto.rx, sotto.ry, 0, 0, Math.PI);
    c.lineTo(cx - sopra.rx, sopra.cy + su);
    c.ellipse(cx, sopra.cy + su, sopra.rx, sopra.ry, 0, Math.PI, 0, true);
    c.closePath();
    let gr = c.createLinearGradient(cx - sopra.rx, 0, cx + sopra.rx, 0);
    gr.addColorStop(0, colore("--solco"));
    gr.addColorStop(0.35, metalloChiaro);
    gr.addColorStop(0.6, metallo);
    gr.addColorStop(1, colore("--solco"));
    c.fillStyle = gr;
    c.fill();
    // Sopra: pietra con due anelli di metallo
    c.beginPath();
    c.ellipse(cx, sopra.cy + su, sopra.rx, sopra.ry, 0, 0, Math.PI * 2);
    gr = c.createRadialGradient(cx, sopra.cy + su - sopra.ry * 0.4, 0, cx, sopra.cy + su, sopra.rx);
    gr.addColorStop(0, colore("--pietra"));
    gr.addColorStop(1, colore("--pietra-scura"));
    c.fillStyle = gr;
    c.fill();
    c.strokeStyle = metalloChiaro;
    c.lineWidth = 2;
    c.stroke();
    for (const [f, col, l] of [[0.92, "rgba(0,0,0,0.45)", 3], [0.88, metalloChiaro, 1.5]]) {
      const e = g.cerchio(g.raggio * f);
      c.beginPath();
      c.ellipse(cx, e.cy + su, e.rx, e.ry, 0, 0, Math.PI * 2);
      c.strokeStyle = col;
      c.lineWidth = l;
      c.stroke();
    }
    // Ombra del prisma sul piedistallo
    const ombra = g.cerchio(g.W * 0.6);
    c.save();
    c.translate(cx, ombra.cy + su);
    c.scale(1, ombra.ry / ombra.rx);
    gr = c.createRadialGradient(0, 0, 0, 0, 0, ombra.rx);
    gr.addColorStop(0, "rgba(0,0,0,0.6)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = gr;
    c.beginPath();
    c.arc(0, 0, ombra.rx, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // --- La console: prisma, cima, piedistallo e il disegno con il dito ---

  function consoleNomai(alCambiare) {
    const prisma = h("div", { class: "prisma" });
    const cima = h("canvas", { class: "cima-prisma", "aria-hidden": "true" });
    const piede = h("canvas", { class: "piedistallo", "aria-hidden": "true" });
    const facce = [0, 1, 2].map((i) => {
      const lastra = h("canvas", { class: "lastra" });
      const scuro = h("span", { class: "ombra-faccia" });
      const el = h("div", { class: "faccia", role: "img", "aria-label": `Esagono ${i + 1}` }, lastra, scuro);
      return { i, el, lastra, scuro, fondo: null, lati: [], percorso: null, ultimo: null, puntatore: null };
    });
    prisma.append(...facce.map((f) => f.el), cima);
    const el = h("div", { class: "console" }, piede, prisma);

    let g = null;
    let giri = 0; // quante volte ha girato
    let angolo = 0; // rotazione attuale del prisma, in gradi
    let giro = null; // promessa del giro in corso
    let attesa = null; // giro in programma dopo un tratto
    let fermo = false;
    let tratto = null; // { id, f }
    let scorri = null; // { id, x }

    const ridisegna = (f) => {
      const c = f.lastra.getContext("2d");
      const s = f.lastra.width / g.W;
      c.setTransform(s, 0, 0, s, 0, 0);
      dipingiFaccia(c, g, f.fondo, f);
    };

    const metti = (gradi) => {
      angolo = gradi;
      prisma.style.transform = `translateZ(${(-g.a).toFixed(2)}px) rotateY(${gradi.toFixed(3)}deg)`;
      for (const f of facce) f.scuro.style.opacity = ombra(f.i * 120 + gradi).toFixed(3);
    };

    // Misure e disegni da capo (all'inizio e quando cambia lo schermo)
    const misura = (largo, altoDisp) => {
      const W = Math.floor(Math.max(180, Math.min(320, largo / 1.3, altoDisp / 1.62)));
      if (g && g.W === W) return;
      g = geometria(W);
      const scala = scalaTela();
      Object.assign(el.style, { width: `${g.Wc}px`, height: `${g.altezza}px`, perspective: `${g.P.toFixed(1)}px`, perspectiveOrigin: `${g.Wc / 2}px ${(g.T - g.alto).toFixed(1)}px` });
      Object.assign(prisma.style, { left: `${g.sx}px`, top: `${g.T}px`, width: `${g.W}px`, height: `${g.Hf}px` });
      for (const f of facce) {
        Object.assign(f.el.style, { width: `${g.W}px`, height: `${g.Hf}px`, transform: `rotateY(${f.i * 120}deg) translateZ(${g.a.toFixed(2)}px)` });
        f.lastra.width = Math.round(g.W * scala);
        f.lastra.height = Math.round(g.Hf * scala);
        f.fondo = fondoFaccia(g, scala, 101 + f.i);
        ridisegna(f);
      }
      const altCima = 3 * g.a;
      cima.width = Math.round(g.W * scala);
      cima.height = Math.round(altCima * scala);
      Object.assign(cima.style, { width: `${g.W}px`, height: `${altCima.toFixed(2)}px`, transform: `translateY(${(-altCima / 2).toFixed(2)}px) translateZ(${(-g.a / 2).toFixed(2)}px) rotateX(90deg)` });
      const cc = cima.getContext("2d");
      cc.setTransform(scala, 0, 0, scala, 0, 0);
      dipingiCima(cc, g);
      piede.width = Math.round(g.Wc * scala);
      piede.height = Math.round(g.altPiede * scala);
      Object.assign(piede.style, { top: `${g.sopraPiede.toFixed(2)}px`, width: `${g.Wc}px`, height: `${g.altPiede}px` });
      const cp = piede.getContext("2d");
      cp.setTransform(scala, 0, 0, scala, 0, 0);
      dipingiPiede(cp, g);
      metti(angolo);
    };

    const dolce = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    // Gira di una faccia avanti (+1) o indietro (-1)
    const gira = (verso) => {
      if (giro) return giro;
      giri += verso;
      const da = angolo;
      const a = -giri * 120;
      if (riduciMovimento()) {
        metti(a);
        return Promise.resolve();
      }
      giro = new Promise((fatto) => {
        let inizio = null;
        const passo = () => {
          const ora = performance.now();
          if (inizio == null) inizio = ora;
          const t = Math.min(1, (ora - inizio) / GIRO_MS);
          metti(da + (a - da) * dolce(t));
          if (t < 1) return requestAnimationFrame(passo);
          giro = null;
          fatto();
        };
        requestAnimationFrame(passo);
      });
      return giro;
    };

    const fronte = () => facce[davanti(giri)];
    const inFaccia = (e, f) => {
      const r = f.el.getBoundingClientRect();
      if (!r.width) return null;
      return [((e.clientX - r.left) * g.W) / r.width, ((e.clientY - r.top) * g.Hf) / r.height];
    };
    const vicino = ([x, y]) => {
      let migliore = null;
      VERTICI.forEach((_, i) => {
        const [vx, vy] = nodo(g, i);
        const d = Math.hypot(vx - x, vy - y);
        if (d <= PRESA * g.k && (!migliore || d < migliore.d)) migliore = { i, d };
      });
      return migliore ? migliore.i : null;
    };

    el.addEventListener("pointerdown", (e) => {
      if (giro || fermo || tratto || scorri) return;
      const f = fronte();
      const p = inFaccia(e, f);
      if (!p) return;
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      const i = vicino(p);
      if (i == null) {
        scorri = { id: e.pointerId, x: e.clientX };
        return;
      }
      clearTimeout(attesa);
      tratto = { id: e.pointerId, f };
      Object.assign(f, { lati: [], percorso: [i], ultimo: i, puntatore: p });
      alCambiare();
      ridisegna(f);
    });
    el.addEventListener("pointermove", (e) => {
      if (scorri && e.pointerId === scorri.id) {
        const dx = e.clientX - scorri.x;
        if (Math.abs(dx) >= TRASCINA_PX) {
          scorri = null;
          clearTimeout(attesa);
          gira(dx < 0 ? 1 : -1);
        }
        return;
      }
      if (!tratto || e.pointerId !== tratto.id) return;
      const f = tratto.f;
      const p = inFaccia(e, f);
      if (!p) return;
      const i = vicino(p);
      if (i != null && i !== f.ultimo) {
        const gia = f.lati.some(([a, b]) => (a === f.ultimo && b === i) || (a === i && b === f.ultimo));
        if (!gia) f.lati.push([f.ultimo, i]);
        f.percorso.push(i);
        f.ultimo = i;
      }
      f.puntatore = p;
      ridisegna(f);
    });
    const fine = (e) => {
      if (scorri && e.pointerId === scorri.id) scorri = null;
      if (!tratto || e.pointerId !== tratto.id) return;
      const f = tratto.f;
      tratto = null;
      Object.assign(f, { percorso: null, ultimo: null, puntatore: null });
      ridisegna(f);
      alCambiare();
      // Finito un simbolo, il prisma mostra la faccia dopo
      if (f.lati.length) attesa = setTimeout(() => !fermo && gira(1), PAUSA_GIRO_MS);
    };
    el.addEventListener("pointerup", fine);
    el.addEventListener("pointercancel", fine);

    return {
      el,
      misura,
      codici: () => facce.map((f) => codice(f.lati)).join("|"),
      // Ferma la console (leva in cima): aspetta che finisca di girare
      ferma: async (si) => {
        fermo = si;
        if (si) {
          clearTimeout(attesa);
          if (giro) await giro;
        }
      },
      // Centro dell'esagono davanti, in punti dello schermo (dove si apre il buco nero)
      centro: () => {
        const r = fronte().el.getBoundingClientRect();
        return { x: r.left + (g.cx * r.width) / g.W, y: r.top + (g.cy * r.height) / g.Hf };
      },
      // Per la fotografia del buco nero: la console da ferma, com'è sullo schermo
      dipingi: (ctx) => {
        const r = el.getBoundingClientRect();
        ctx.drawImage(piede, r.left, r.top + g.sopraPiede, g.Wc, g.altPiede);
        // La cima: i due spigoli davanti restano dove sono, la punta dietro si avvicina al
        // punto da cui guarda la telecamera
        const s = g.P / (g.P + 3 * g.a);
        const ox = r.left + g.Wc / 2;
        const oy = r.top + g.T - g.alto;
        const sin = [r.left + g.sx, r.top + g.T];
        const des = [r.left + g.sx + g.W, r.top + g.T];
        const punta = [ox + (r.left + g.sx + g.W / 2 - ox) * s, oy + (r.top + g.T - oy) * s];
        const A = (des[0] - sin[0]) / g.W;
        const B = (des[1] - sin[1]) / g.W;
        const alt = 3 * g.a;
        const C = (sin[0] + (des[0] - sin[0]) / 2 - punta[0]) / alt;
        const D = (sin[1] + (des[1] - sin[1]) / 2 - punta[1]) / alt;
        ctx.save();
        ctx.transform(A, B, C, D, sin[0] - alt * C, sin[1] - alt * D);
        ctx.drawImage(cima, 0, 0, g.W, alt);
        ctx.restore();
        const f = fronte().el.getBoundingClientRect();
        ctx.drawImage(fronte().lastra, f.left, f.top, f.width, f.height);
      },
    };
  }

  // La leva per partire: un tondino di vetro viola da trascinare dal basso verso l'alto.
  // Arrivato in cima chiama partenza(); lasciato prima, ricade giù.
  function leva(partenza) {
    const riempimento = h("span", { class: "riempimento-leva" });
    const pomello = h("button", { class: "pomello", type: "button", "aria-label": "Parti" });
    const binario = h("div", { class: "leva" }, riempimento, pomello);
    let presa = null; // { id, y, corsa }
    let ferma = false;

    const metti = (salita) => {
      pomello.style.transform = `translateY(${-salita}px)`;
      // Giù del tutto, niente riempimento: il tondino resta solo vetro
      riempimento.style.height = salita > 2 ? `${Math.round(salita + pomello.offsetHeight / 2 + 8)}px` : "0";
    };
    const corsa = () => binario.clientHeight - pomello.offsetHeight - 16;
    const giu = () => {
      pomello.classList.remove("trascinato");
      riempimento.classList.remove("trascinato");
      metti(0);
    };
    const su = () => {
      const c = corsa();
      pomello.classList.remove("trascinato");
      riempimento.classList.remove("trascinato");
      metti(c);
      partenza();
    };

    pomello.addEventListener("pointerdown", (e) => {
      if (ferma) return;
      e.preventDefault();
      pomello.setPointerCapture?.(e.pointerId);
      presa = { id: e.pointerId, y: e.clientY, corsa: corsa() };
      pomello.classList.add("trascinato");
      riempimento.classList.add("trascinato");
    });
    pomello.addEventListener("pointermove", (e) => {
      if (!presa || e.pointerId !== presa.id) return;
      const salita = Math.max(0, Math.min(presa.corsa, presa.y - e.clientY));
      metti(salita);
    });
    const lascia = (e) => {
      if (!presa || e.pointerId !== presa.id) return;
      const salita = Math.max(0, Math.min(presa.corsa, presa.y - e.clientY));
      const arrivato = salita >= presa.corsa * 0.9;
      presa = null;
      if (arrivato) su();
      else giu();
    };
    pomello.addEventListener("pointerup", lascia);
    pomello.addEventListener("pointercancel", lascia);
    // Da tastiera: freccia su, Invio o spazio
    pomello.addEventListener("keydown", (e) => {
      if (ferma || !["ArrowUp", "Enter", " "].includes(e.key)) return;
      e.preventDefault();
      su();
    });
    pomello.addEventListener("click", (e) => e.preventDefault());

    return {
      el: binario,
      giu,
      blocca: (si) => {
        ferma = si;
      },
    };
  }

  // --- La "fotografia" della schermata, per il buco nero che la piega ---

  function capsula(ctx, x, y, w, hh, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + hh, r);
    ctx.arcTo(x + w, y + hh, x, y + hh, r);
    ctx.arcTo(x, y + hh, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Ridisegna cielo, console (con i tratti fatti) e leva com'è adesso sullo schermo
  function dipingiSchermata(ctx, cielo, nomai, leva) {
    ctx.drawImage(cielo, 0, 0, cielo.clientWidth, cielo.clientHeight);
    nomai.dipingi(ctx);
    // La leva: binario di vetro (il cielo dietro sfocato, come fa il vetro vero), viola fin dove
    // è salito il tondino, tondino di vetro
    const b = leva.el.getBoundingClientRect();
    ctx.save();
    capsula(ctx, b.left, b.top, b.width, b.height, b.width / 2);
    ctx.clip();
    ctx.filter = "blur(18px)";
    ctx.drawImage(cielo, 0, 0, cielo.clientWidth, cielo.clientHeight);
    ctx.restore();
    ctx.filter = "none";
    capsula(ctx, b.left, b.top, b.width, b.height, b.width / 2);
    const vetro = ctx.createLinearGradient(0, b.top, 0, b.bottom);
    vetro.addColorStop(0, colore("--vetro-chiaro"));
    vetro.addColorStop(1, colore("--vetro"));
    ctx.fillStyle = vetro;
    ctx.fill();
    ctx.strokeStyle = colore("--vetro-bordo");
    ctx.lineWidth = 1;
    ctx.stroke();
    const pieno = leva.el.querySelector(".riempimento-leva").getBoundingClientRect();
    if (pieno.height > 0) {
      capsula(ctx, pieno.left, pieno.top, pieno.width, pieno.height, pieno.width / 2);
      const g = ctx.createLinearGradient(0, pieno.bottom, 0, pieno.top);
      g.addColorStop(0, colore("--viola-vetro"));
      g.addColorStop(1, "rgba(169, 139, 255, 0.08)");
      ctx.fillStyle = g;
      ctx.fill();
    }
    const t = leva.el.querySelector(".pomello").getBoundingClientRect();
    const cx = t.left + t.width / 2;
    const cy = t.top + t.height / 2;
    const rr = t.width / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    // Sotto il vetro del tondino il viola si schiarisce (nella pagina lo fa il filtro del vetro)
    ctx.fillStyle = colore("--viola-vetro");
    ctx.fill();
    const corpo = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
    corpo.addColorStop(0, colore("--vetro-viola-centro"));
    corpo.addColorStop(0.72, colore("--vetro-viola-bordo-dentro"));
    corpo.addColorStop(1, colore("--vetro-viola-orlo"));
    ctx.fillStyle = corpo;
    ctx.fill();
    const luce = ctx.createRadialGradient(cx - rr * 0.24, cy - rr * 0.56, 0, cx - rr * 0.24, cy - rr * 0.56, rr * 0.5);
    luce.addColorStop(0, colore("--vetro-riflesso"));
    luce.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = luce;
    ctx.fill();
    ctx.strokeStyle = colore("--vetro-viola-bordo");
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Mostra la schermata e risolve quando le coordinate sono giuste (subito, se già inserite
  // in questa apertura dell'app). Nessuna scritta e nessun segno di giusto o sbagliato: con le
  // coordinate giuste si entra, con quelle sbagliate la leva ricade e basta (i tratti restano,
  // ogni faccia si ridisegna da capo toccandola). Chi non le conosce deve indovinare.
  function chiedi() {
    if (giaEntrato()) return Promise.resolve();
    return new Promise((fatto) => {
      let bloccato = false;
      const nomai = consoleNomai(() => {});
      const parti = async () => {
        if (bloccato) return;
        bloccato = true;
        comando.blocca(true);
        await nomai.ferma(true);
        if (giuste(nomai.codici())) {
          ricorda();
          // Si apre il buco nero e ci si entra (app/se-buconero.js); a schermo bianco, sotto, la wiki
          setTimeout(async () => {
            // Il buco si apre al centro dell'esagono davanti e piega la schermata attorno a sé
            await window.SE.buconero.attraversa({
              dipingi: (ctx) => dipingiSchermata(ctx, cielo, nomai, comando),
              centro: nomai.centro(),
            });
            window.removeEventListener("resize", adatta);
            schermo.remove();
            document.body.classList.remove("bloccato");
            fatto();
          }, 350);
        } else {
          setTimeout(() => {
            comando.giu();
            comando.blocca(false);
            nomai.ferma(false);
            bloccato = false;
          }, 600);
        }
      };
      const comando = leva(parti);
      // Il cielo stellato dietro (app/se-cielo.js)
      const cielo = h("canvas", { class: "cielo-stellato", "aria-hidden": "true" });
      const riquadro = h("div", { class: "riquadro-coordinate" }, nomai.el, comando.el);
      const schermo = h("div", { class: "coordinate", role: "dialog", "aria-modal": "true", "aria-label": "Selvaggi Esterni" }, cielo, riquadro);
      // La console grande quanto lo schermo permette, con la leva sotto
      const adatta = () => {
        window.SE.cielo.disegna(cielo);
        const st = getComputedStyle(schermo);
        const largo = schermo.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
        const alto = schermo.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom) - comando.el.offsetHeight - 28;
        nomai.misura(largo, alto);
      };
      document.body.classList.add("bloccato");
      document.body.append(schermo);
      adatta();
      window.addEventListener("resize", adatta);
      comando.giu();
    });
  }

  // Vale per le prove: le tre coordinate (codici dei lati, separati da "|") sono quelle giuste?
  const giuste = (tutte) => impronta(tutte) === IMPRONTA;

  window.SE.coordinate = { chiedi, impronta, codice, giuste, davanti, ombra };
})();
