// Il cielo stellato dietro gli esagoni: stelle di tanti colori e grandezze, la Via Lattea, nebulose,
// galassie lontane, un paio di pianeti e un piccolo sistema solare. Disegnato una volta su una
// tela (sempre uguale: i numeri a caso partono dallo stesso seme), che serve anche al buco nero
// come sfondo da piegare.
(function () {
  "use strict";

  // Generatore di numeri a caso con seme (mulberry32): lo stesso cielo a ogni apertura
  function casuale(seme) {
    let x = seme >>> 0;
    return () => {
      x = (x + 0x6d2b79f5) >>> 0;
      let t = x;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Colori delle stelle: bianche, azzurre, gialle, arancio, rosse (come le classi spettrali)
  const STELLE = ["255,255,255", "205,220,255", "180,200,255", "255,244,220", "255,222,170", "255,190,150", "255,160,140"];

  function bagliore(c, x, y, raggio, colore, alfa) {
    const g = c.createRadialGradient(x, y, 0, x, y, raggio);
    g.addColorStop(0, `rgba(${colore},${alfa})`);
    g.addColorStop(1, `rgba(${colore},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, raggio, 0, Math.PI * 2);
    c.fill();
  }

  function stella(c, x, y, r, colore, alfa) {
    c.fillStyle = `rgba(${colore},${alfa})`;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  // Galassia ellittica o a spirale, vista inclinata
  function galassia(c, x, y, raggio, angolo, schiacciata, spirale, a) {
    c.save();
    c.translate(x, y);
    c.rotate(angolo);
    c.scale(1, schiacciata);
    bagliore(c, 0, 0, raggio, "200,190,255", 0.22);
    bagliore(c, 0, 0, raggio * 0.35, "255,240,220", 0.55);
    if (spirale) {
      for (let braccio = 0; braccio < 2; braccio++) {
        for (let k = 0; k < 70; k++) {
          const t = k / 70;
          const ang = braccio * Math.PI + t * 4.2;
          const d = raggio * (0.15 + 0.9 * t);
          const px = Math.cos(ang) * d + (a() - 0.5) * raggio * 0.12;
          const py = Math.sin(ang) * d + (a() - 0.5) * raggio * 0.12;
          stella(c, px, py, 0.4 + a() * 0.6, a() < 0.5 ? "190,200,255" : "255,220,240", 0.25 + 0.35 * (1 - t));
        }
      }
    }
    c.restore();
  }

  // Pianeta illuminato da un lato, con un anello se serve
  function pianeta(c, x, y, r, chiaro, scuro, anello) {
    if (anello) {
      c.save();
      c.translate(x, y);
      c.rotate(-0.35);
      c.scale(1, 0.28);
      c.strokeStyle = "rgba(220,200,170,0.35)";
      c.lineWidth = r * 0.35;
      c.beginPath();
      c.arc(0, 0, r * 1.9, Math.PI, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    const g = c.createRadialGradient(x - r * 0.45, y - r * 0.45, r * 0.1, x, y, r * 1.05);
    g.addColorStop(0, chiaro);
    g.addColorStop(0.65, scuro);
    g.addColorStop(1, "rgba(5,6,14,1)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    bagliore(c, x, y, r * 1.6, "160,170,255", 0.08);
    if (anello) {
      c.save();
      c.translate(x, y);
      c.rotate(-0.35);
      c.scale(1, 0.28);
      c.strokeStyle = "rgba(230,210,180,0.45)";
      c.lineWidth = r * 0.35;
      c.beginPath();
      c.arc(0, 0, r * 1.9, 0, Math.PI);
      c.stroke();
      c.restore();
    }
  }

  // Un sistema solare lontano: una stella gialla, le orbite appena visibili e i pianetini
  function sistema(c, x, y, a) {
    c.save();
    c.translate(x, y);
    c.scale(1, 0.45);
    c.strokeStyle = "rgba(180,190,255,0.12)";
    c.lineWidth = 0.7;
    const orbite = [12, 20, 30, 41];
    for (const o of orbite) {
      c.beginPath();
      c.arc(0, 0, o, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
    bagliore(c, x, y, 14, "255,220,150", 0.45);
    stella(c, x, y, 2.2, "255,245,215", 1);
    for (const o of orbite) {
      const ang = a() * Math.PI * 2;
      stella(c, x + Math.cos(ang) * o, y + Math.sin(ang) * o * 0.45, 0.9 + a() * 0.8, a() < 0.5 ? "150,200,255" : "230,180,140", 0.9);
    }
  }

  // Disegna il cielo su una tela grande quanto lo schermo (w, h in punti CSS)
  function disegna(tela) {
    const scala = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, tela.clientWidth);
    const h = Math.max(1, tela.clientHeight);
    tela.width = Math.round(w * scala);
    tela.height = Math.round(h * scala);
    const c = tela.getContext("2d");
    c.setTransform(scala, 0, 0, scala, 0, 0);
    const a = casuale(1977);

    // Fondo dello spazio
    const fondo = c.createLinearGradient(0, 0, w * 0.4, h);
    fondo.addColorStop(0, "#070a1a");
    fondo.addColorStop(1, "#02030a");
    c.fillStyle = fondo;
    c.fillRect(0, 0, w, h);

    // Nebulose leggere
    bagliore(c, w * 0.15, h * 0.2, Math.max(w, h) * 0.45, "120,70,200", 0.10);
    bagliore(c, w * 0.9, h * 0.65, Math.max(w, h) * 0.4, "40,140,150", 0.08);
    bagliore(c, w * 0.55, h * 0.95, Math.max(w, h) * 0.35, "170,60,140", 0.06);

    // La Via Lattea: una fascia in diagonale di luce e stelline fitte
    const ang = -1.0;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const lungo = Math.hypot(w, h);
    const lungo2 = (t) => [cx + Math.cos(ang) * t * lungo, cy + Math.sin(ang) * t * lungo];
    for (let i = 0; i < 70; i++) {
      const [x, y] = lungo2(a() - 0.5);
      const off = (a() - 0.5) * 60;
      bagliore(c, x - Math.sin(ang) * off, y + Math.cos(ang) * off, 40 + a() * 90, a() < 0.6 ? "150,140,230" : "110,170,210", 0.035 + a() * 0.03);
    }
    const fitte = Math.round((w * h) / 140);
    for (let i = 0; i < fitte; i++) {
      const [x, y] = lungo2(a() - 0.5);
      const g = (a() + a() + a() - 1.5) * 70;
      stella(c, x - Math.sin(ang) * g, y + Math.cos(ang) * g, 0.25 + a() * 0.45, STELLE[Math.floor(a() * 3)], 0.25 + a() * 0.5);
    }

    // Stelle sparse in tutto il cielo
    const sparse = Math.round((w * h) / 380);
    for (let i = 0; i < sparse; i++) {
      const m = a();
      stella(c, a() * w, a() * h, m < 0.85 ? 0.3 + a() * 0.5 : 0.7 + a() * 0.7, STELLE[Math.floor(a() * STELLE.length)], 0.35 + a() * 0.65);
    }

    // Galassie lontane (una a spirale)
    galassia(c, w * 0.18, h * 0.12, 22, 0.6, 0.38, true, a);
    galassia(c, w * 0.84, h * 0.46, 12, -0.4, 0.45, false, a);
    galassia(c, w * 0.32, h * 0.72, 9, 1.2, 0.35, false, a);
    galassia(c, w * 0.66, h * 0.08, 7, 2.2, 0.5, false, a);

    // Stelle luminose con il bagliore e le punte di luce
    for (let i = 0; i < 14; i++) {
      const x = a() * w;
      const y = a() * h;
      const col = STELLE[Math.floor(a() * STELLE.length)];
      const r = 0.9 + a() * 1.1;
      bagliore(c, x, y, r * 7, col, 0.28);
      stella(c, x, y, r, "255,255,255", 1);
      if (i % 3 === 0) {
        c.strokeStyle = `rgba(${col},0.35)`;
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(x - r * 9, y);
        c.lineTo(x + r * 9, y);
        c.moveTo(x, y - r * 9);
        c.lineTo(x, y + r * 9);
        c.stroke();
      }
    }

    // Pianeti e un sistema solare
    pianeta(c, w * 0.82, h * 0.16, Math.min(w, h) * 0.045, "#d9b98a", "#6b4a2e", true);
    pianeta(c, w * 0.13, h * 0.9, Math.min(w, h) * 0.028, "#9fd3e6", "#24506a", false);
    sistema(c, w * 0.76, h * 0.86, a);
  }

  window.SE.cielo = { disegna };
})();
