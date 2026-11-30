// Schermata d'ingresso: per entrare nella wiki si inseriscono le coordinate dell'Occhio
// dell'universo, disegnandole con il dito sui vertici di tre esagoni (come lo sblocco a
// sequenza dei telefoni). Ogni coordinata è un tratto solo: conta quali vertici sono collegati,
// non da dove si parte.
//
// Per scelta dell'utente non c'è nessuna scritta né nessun segno di giusto o sbagliato: tre
// esagoni e una leva di vetro da portare in cima. Si chiedono a ogni apertura dell'app
// (sessionStorage): ricaricando la pagina nella stessa apertura non si richiedono.
//
// È un gioco, non una protezione: chi può aprire l'app è già nella tailnet (o ha ricevuto il
// dispositivo condiviso). Nell'app la soluzione non sta in chiaro, ma solo come impronta (in
// chiaro c'è solo in test/coordinate.test.js, che controlla l'impronta).
(function () {
  "use strict";
  const { h, s } = window.SE;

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

  const punti = (lista) => lista.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const esagonino = ([cx, cy], r) => punti([0, 1, 2, 3, 4, 5].map((i) => [cx + r * Math.cos((Math.PI / 3) * i), cy + r * Math.sin((Math.PI / 3) * i)]));

  // Un esagono su cui si disegna una coordinata
  function esagono(numero, alCambiare) {
    let lati = [];
    let percorso = null; // vertici toccati nel tratto in corso
    let ultimo = null;

    const linee = s("g", { class: "lati" });
    const scia = s("line", { class: "scia", x1: 0, y1: 0, x2: 0, y2: 0 });
    const nodi = VERTICI.map((v, i) => s("polygon", { class: "nodo", points: esagonino(v, 12), dataset: { i } }));
    const svg = s(
      "svg",
      { class: "esagono", viewBox: "-125 -112 250 224", role: "img", "aria-label": `Esagono ${numero}` },
      s("polygon", { class: "guida", points: punti(VERTICI) }),
      linee,
      scia,
      nodi,
    );

    const disegna = () => {
      linee.replaceChildren(
        ...lati.flatMap(([a, b]) => {
          const [x1, y1] = VERTICI[a];
          const [x2, y2] = VERTICI[b];
          return [s("line", { class: "banda", x1, y1, x2, y2 }), s("line", { class: "filo", x1, y1, x2, y2 })];
        }),
      );
      const usati = new Set([...lati.flat(), ...(percorso || [])]);
      nodi.forEach((n, i) => n.classList.toggle("acceso", usati.has(i)));
    };

    const inSvg = (e) => {
      const m = svg.getScreenCTM();
      if (!m) return null;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      return [p.x, p.y];
    };
    const vicino = ([x, y]) => {
      let migliore = null;
      VERTICI.forEach(([vx, vy], i) => {
        const d = Math.hypot(vx - x, vy - y);
        if (d <= PRESA && (!migliore || d < migliore.d)) migliore = { i, d };
      });
      return migliore ? migliore.i : null;
    };
    const mostraScia = (p) => {
      if (ultimo == null || !p) return scia.classList.remove("visibile");
      const [x1, y1] = VERTICI[ultimo];
      Object.entries({ x1, y1, x2: p[0], y2: p[1] }).forEach(([k, v]) => scia.setAttribute(k, v));
      scia.classList.add("visibile");
    };

    svg.addEventListener("pointerdown", (e) => {
      const p = inSvg(e);
      const i = p && vicino(p);
      if (i == null) return;
      e.preventDefault();
      svg.setPointerCapture?.(e.pointerId);
      lati = [];
      percorso = [i];
      ultimo = i;
      alCambiare("inizio");
      disegna();
      mostraScia(p);
    });
    svg.addEventListener("pointermove", (e) => {
      if (percorso == null) return;
      const p = inSvg(e);
      if (!p) return;
      const i = vicino(p);
      if (i != null && i !== ultimo) {
        const gia = lati.some(([a, b]) => (a === ultimo && b === i) || (a === i && b === ultimo));
        if (!gia) lati.push([ultimo, i]);
        percorso.push(i);
        ultimo = i;
        disegna();
      }
      mostraScia(p);
    });
    const fine = () => {
      if (percorso == null) return;
      percorso = null;
      ultimo = null;
      mostraScia(null);
      disegna();
      alCambiare("fine");
    };
    svg.addEventListener("pointerup", fine);
    svg.addEventListener("pointercancel", fine);

    return {
      el: svg,
      lati: () => lati.map(([a, b]) => [a, b]),
      codice: () => codice(lati),
      pieno: () => lati.length > 0,
      svuota: () => {
        lati = [];
        percorso = null;
        ultimo = null;
        mostraScia(null);
        disegna();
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

  const colore = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();

  function capsula(ctx, x, y, w, hh, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + hh, r);
    ctx.arcTo(x + w, y + hh, x, y + hh, r);
    ctx.arcTo(x, y + hh, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Ridisegna cielo, esagoni (con i tratti fatti) e leva com'è adesso sullo schermo
  function dipingiSchermata(ctx, cielo, esagoni, leva) {
    const viola = colore("--viola");
    ctx.drawImage(cielo, 0, 0, cielo.clientWidth, cielo.clientHeight);
    for (const e of esagoni) {
      const r = e.el.getBoundingClientRect();
      const k = r.width / 250; // viewBox largo 250
      const p = ([x, y]) => [r.left + (x + 125) * k, r.top + (y + 112) * k];
      capsula(ctx, r.left, r.top, r.width, r.height, 14);
      ctx.fillStyle = colore("--pannello-vetro");
      ctx.fill();
      ctx.strokeStyle = colore("--bordo");
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([6 * k, 8 * k]);
      ctx.strokeStyle = colore("--bordo-forte");
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      VERTICI.forEach((v, i) => (i ? ctx.lineTo(...p(v)) : ctx.moveTo(...p(v))));
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = "round";
      const lati = e.lati();
      for (const [largh, alfa] of [[20, 0.35], [4, 1]]) {
        ctx.strokeStyle = viola;
        ctx.globalAlpha = alfa;
        ctx.lineWidth = largh * k;
        for (const [a, b] of lati) {
          ctx.beginPath();
          ctx.moveTo(...p(VERTICI[a]));
          ctx.lineTo(...p(VERTICI[b]));
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      const accesi = new Set(lati.flat());
      VERTICI.forEach((v, i) => {
        const [cx, cy] = p(v);
        ctx.beginPath();
        for (let j = 0; j < 6; j++) {
          const x = cx + 12 * k * Math.cos((Math.PI / 3) * j);
          const y = cy + 12 * k * Math.sin((Math.PI / 3) * j);
          j ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = accesi.has(i) ? viola : colore("--sfondo");
        ctx.fill();
        ctx.strokeStyle = viola;
        ctx.lineWidth = 3 * k;
        ctx.stroke();
      });
    }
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
  // ogni esagono si ridisegna da capo toccandolo). Chi non le conosce deve indovinare.
  function chiedi() {
    if (giaEntrato()) return Promise.resolve();
    return new Promise((fatto) => {
      let bloccato = false;
      const esagoni = [1, 2, 3].map((n) =>
        esagono(n, () => {}),
      );
      const parti = () => {
        if (bloccato) return;
        bloccato = true;
        comando.blocca(true);
        const tutte = esagoni.map((x) => x.codice()).join("|");
        if (giuste(tutte)) {
          ricorda();
          // Si apre il buco nero e ci si entra (app/se-buconero.js); a schermo bianco, sotto, la wiki
          setTimeout(async () => {
            // Il buco si apre al centro dell'esagono di mezzo e piega la schermata attorno a sé
            const mezzo = esagoni[1].el.getBoundingClientRect();
            await window.SE.buconero.attraversa({
              dipingi: (ctx) => dipingiSchermata(ctx, cielo, esagoni, comando),
              centro: { x: mezzo.left + mezzo.width / 2, y: mezzo.top + mezzo.height / 2 },
            });
            window.removeEventListener("resize", ridisegnaCielo);
            schermo.remove();
            document.body.classList.remove("bloccato");
            fatto();
          }, 350);
        } else {
          setTimeout(() => {
            comando.giu();
            comando.blocca(false);
            bloccato = false;
          }, 600);
        }
      };
      const comando = leva(parti);
      // Il cielo stellato dietro (app/se-cielo.js)
      const cielo = h("canvas", { class: "cielo-stellato", "aria-hidden": "true" });
      const ridisegnaCielo = () => window.SE.cielo.disegna(cielo);
      const schermo = h(
        "div",
        { class: "coordinate", role: "dialog", "aria-modal": "true", "aria-label": "Selvaggi Esterni" },
        cielo,
        h("div", { class: "riquadro-coordinate" }, h("div", { class: "esagoni" }, esagoni.map((x) => x.el)), comando.el),
      );
      document.body.classList.add("bloccato");
      document.body.append(schermo);
      ridisegnaCielo();
      window.addEventListener("resize", ridisegnaCielo);
      comando.giu();
    });
  }

  // Vale per le prove: le tre coordinate (codici dei lati, separati da "|") sono quelle giuste?
  const giuste = (tutte) => impronta(tutte) === IMPRONTA;

  window.SE.coordinate = { chiedi, impronta, codice, giuste };
})();
