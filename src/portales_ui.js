// portales_ui.js — IDENTIDAD VISUAL de los portales y TRANSICIÓN entre dimensiones (Multiverso F5, rehecho en v2.372). Solo dibujo (2D): sin estado de partida, sin azar, sin relojes de pared.
// Tres capas, todas leen los mismos datos del portal (color, icono, nombre, requisitos):
//   1) arco(): ARCO DE PIEDRA con runas y REMOLINO por capas (se ordena con los personajes por su Y: el jugador pasa por delante).
//   2) pintar(): LUZ sobre todo lo demás (resplandor, brillo en el suelo y chispas); va después de la luz nocturna para que un portal abierto brille de noche.
//   3) etiqueta(): cartel flotante al acercarse (nombre, destino y, si está cerrado, lo que falta) y velo()/entrar(): transición con iris y remolino al cambiar de dimensión.
// Tres estados: cerrado (piedra apagada y remolino casi quieto), abierto (runas encendidas y remolino vivo) y «despierto» (te acercas: todo se intensifica). Lo único que se guarda aquí es visual (suavizados de brillo), nunca partida.
(function (root) {
  'use strict';
  const G = (root.G = root.G || {}), T = 16, DEF = '#b9a2ff', DUR = 1.6, CERCA = 56, AW = 30, AH = 30;
  const M2 = Math, rgb = (c) => { const n = parseInt(String(c || DEF).slice(1), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const hex = (c, a) => { const q = rgb(c); return 'rgba(' + q[0] + ',' + q[1] + ',' + q[2] + ',' + a.toFixed(3) + ')'; };
  const mez = (a, b, k) => { const p = rgb(a), q = rgb(b), f = (i) => M2.round(p[i] + (q[i] - p[i]) * k); return '#' + [f(0), f(1), f(2)].map((v) => ('0' + v.toString(16)).slice(-2)).join(''); };
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };   // ruido determinista por casilla (nunca azar)
  const lim = (a, b, x) => (x < a ? a : x > b ? b : x);
  const estado = { desde: null, nombre: '', color: DEF, icono: '', hasta: null };   // transición en curso (solo visual)
  const vis = {};   // suavizado visual por portal: { a: despierto 0-1, t: reloj del último cuadro, e: etiqueta 0-1, cerca: ya sonó }
  let evento = null, mapaVisto = '';   // mapaVisto: al llegar a un mapa, ningún cartel ni sonido hasta alejarte una vez de su portal (al llegar por uno no debe saltar solo)
  const alMapa = (id) => { if (mapaVisto !== id) { mapaVisto = id; Object.keys(vis).forEach((c) => { vis[c].lejos = false; }); } };

  // ── ICONOS 7×7 (por nombre de portal.icono; uno desconocido = rombo) ──
  const ICON = {
    eco: ['..###..', '.#...#.', '#.###.#', '#.#.#.#', '#.###.#', '.#...#.', '..###..'],
    hoja: ['....###', '...####', '..#####', '.#####.', '#####..', '.#.....', '#......'],
    llama: ['...#...', '..##...', '..###..', '.#####.', '#######', '#######', '.#####.'],
    gota: ['...#...', '...#...', '..###..', '.#####.', '#######', '#######', '.#####.'],
    estrella: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'],
    luna: ['..####.', '.##....', '##.....', '##.....', '##.....', '.##....', '..####.'],
    cristal: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
    ancla: ['...#...', '..###..', '...#...', '#######', '...#...', '#..#..#', '.#####.'],
    rombo: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
  };
  const glifo = (ctx, n, x, y, k, col, borde) => {
    const g = ICON[n] || ICON.rombo;
    if (borde) { ctx.fillStyle = borde; g.forEach((f, j) => { for (let i = 0; i < 7; i++) if (f[i] === '#') ctx.fillRect(x + (i - 1) * k, y + (j - 1) * k, 3 * k, 3 * k); }); }
    ctx.fillStyle = col; g.forEach((f, j) => { for (let i = 0; i < 7; i++) if (f[i] === '#') ctx.fillRect(x + i * k, y + j * k, k, k); });
  };

  // ── PIEDRA DEL ARCO: forma y sombreado calculados una vez (matriz de tonos) ──
  // Coordenadas locales 28×30: pilares de 4 px con curva de radio 11 centrada en (14, 11.5); base de 4 px de alto; hueco interior de radio 7.
  const CX = 14, CY = 11.5, RE = 11, RI = 7, SUELO = 26;
  let piedra = null;   // [{ x, y, t }] t: 0 contorno, 1 oscuro, 2 medio, 3 claro, 4 muy oscuro (hueco)
  function dentro(x, y) {   // ¿(x,y) es píedra? 0 no · 1 sí
    const dx = x + 0.5 - CX, dy = y + 0.5 - CY;
    if (y >= SUELO && y < AH) return x >= 0 && x < 28 ? 1 : 0;   // zócalo
    if (y > CY) return M2.abs(dx) <= RE && M2.abs(dx) >= RI ? 1 : 0;   // pilares
    const r = M2.hypot(dx, dy); return r <= RE && r >= RI ? 1 : 0;   // arco
  }
  function hueco(x, y) {   // ¿(x,y) es el hueco del portal?
    const dx = x + 0.5 - CX, dy = y + 0.5 - CY;
    if (y >= SUELO) return 0; if (y > CY) return M2.abs(dx) < RI ? 1 : 0;
    return M2.hypot(dx, dy) < RI ? 1 : 0;
  }
  function labrar() {
    if (piedra) return piedra; piedra = [];
    const sol = (x, y) => (x < 0 || y < 0 || x >= 28 || y >= AH ? 0 : dentro(x, y));
    for (let y = 0; y < AH; y++) for (let x = 0; x < 28; x++) {
      if (!sol(x, y)) continue;
      const dx = x + 0.5 - CX, dy = y + 0.5 - CY, borde = !sol(x - 1, y) || !sol(x + 1, y) || !sol(x, y - 1) || !sol(x, y + 1);
      const vecinoHueco = hueco(x - 1, y) || hueco(x + 1, y) || hueco(x, y - 1) || hueco(x, y + 1);
      let t = 2;
      if (borde && !vecinoHueco) t = 0;   // contorno exterior
      else if (vecinoHueco) t = 1;   // reborde interior en sombra (da profundidad al hueco)
      else {
        const arco = y <= CY && dentro(x, y) && y < SUELO, ang = M2.atan2(dy, dx);
        const junta = arco ? (M2.abs(((ang * 180 / M2.PI + 360) % 22.5) - 11.25) > 10.2) : (y >= SUELO ? (x % 7 === 3 && y > SUELO) : (y % 5 === 0));   // juntas de las dovelas / los sillares
        const luz = !sol(x - 1, y - 1) || !sol(x, y - 1) || (dx < -6 && dy < 3);
        t = junta ? 1 : luz ? 3 : hash(x, y) < 0.16 ? (hash(y, x) < 0.5 ? 3 : 1) : 2;
      }
      if (y >= SUELO && y === SUELO && !borde) t = 3;   // borde superior del zócalo
      piedra.push({ x, y, t });
    }
    return piedra;
  }
  const TONOS = ['#2a1b30', '#5b546d', '#8a8399', '#b3acc2'];
  // Runas: cuatro huecos en cada pilar y tres sobre el arco. {x,y,glifo 2×3}
  const RUNAS = [[4, 13], [4, 17], [4, 21], [22, 13], [22, 17], [22, 21], [8, 3], [19, 3], [13, 0]];
  const GR = [[1, 0, 0, 1, 1, 1], [1, 1, 0, 0, 1, 1], [0, 1, 1, 1, 0, 1], [1, 0, 1, 0, 1, 0]];   // 4 formas de rune 2×3 (índice por hash)

  // Paleta del remolino a partir del color del portal y de cuánto «despierta» (0 cerrado – 1 pleno).
  function rampa(col, a) {
    const apagado = ['#17111f', '#211a2e', '#2d2540', '#3a3150'];
    const vivo = [mez(col, '#120a22', 0.72), mez(col, '#120a22', 0.38), col, mez(col, '#ffffff', 0.42)];
    return vivo.map((v, i) => mez(apagado[i], v, a));
  }
  function suave(clave, clock, objetivo, vel) {   // suavizado visual: depende solo del reloj del cuadro (mismo reloj ⇒ mismo resultado)
    const s = vis[clave] || (vis[clave] = { a: objetivo, t: clock, e: 0, cerca: false });
    const dt = lim(0, 0.1, clock - s.t); s.t = clock; s.a += (objetivo - s.a) * M2.min(1, dt * vel); return s;
  }
  function estadoPortal(M, p, clock, j, est) {
    const ok = !j || !G.portales || G.portales.comprobar(j, p.portal, est).ok, d = j && j.mapa === M.id ? M2.hypot(j.x - (p.x * T + 8), j.y - (p.y * T + 8)) : 999;
    const prox = lim(0, 1, 1 - (d - 24) / (CERCA - 24)), obj = ok ? 0.55 + 0.45 * prox : 0.04 + 0.1 * prox, s = suave(M.id + ':' + p.id, clock, obj, 5);
    alMapa(M.id); s.ok = ok; s.prox = prox; s.d = d; if (d > CERCA + 8) s.lejos = true; return s;
  }

  const ui = (G.portalesUI = {
    DUR,
    // Portales visibles de un mapa (para el dibujo y las pruebas).
    portales(M) { return (M && M.puertas ? M.puertas : []).filter((p) => p && p.portal); },
    // 1) El ARCO: piedra, runas y remolino. `p` = puerta con portal. Se llama en el orden de profundidad (clave Y = p.y*16+10).
    arco(ctx, M, p, cam, clock, j, est, VW, VH) {
      const bx = M2.round(p.x * T + 8 - cam.x) - CX, by = M2.round(p.y * T + T - cam.y) - AH;   // esquina superior izquierda del dibujo 28×30
      if (bx < -30 || by < -30 || bx > (VW || 4000) + 2 || by > (VH || 4000) + 2) return;
      const s = estadoPortal(M, p, clock, j, est), col = p.portal.color || DEF, a = s.a, ok = s.ok;
      const r4 = rampa(col, lim(0, 1, a)), vel = 0.35 + 2.2 * a;
      ctx.save();
      // remolino: bandas en espiral cuantizadas a 4 tonos (hueco de 14 de ancho)
      for (let y = 0; y < SUELO; y++) for (let x = 7; x <= 20; x++) {
        if (!hueco(x, y)) continue;
        const ox = x + 0.5 - CX, oy = (y + 0.5 - 15) * 0.62, r = M2.hypot(ox, oy), an = M2.atan2(oy, ox);
        const v = M2.sin(an * 2 + r * 0.62 - clock * vel) + 0.45 * M2.sin(an * 3 - clock * vel * 0.55 + r * 0.25) - r * 0.05;
        let t = v > 0.7 ? 3 : v > 0.05 ? 2 : v > -0.7 ? 1 : 0;
        if (a > 0.5 && r < 1.9) t = 3;   // núcleo luminoso
        ctx.fillStyle = r4[t]; ctx.fillRect(bx + x, by + y, 1, 1);
      }
      // sombra interior sobre el remolino (borde superior, da hondura)
      ctx.fillStyle = 'rgba(8,4,16,0.28)'; for (let x = 7; x <= 20; x++) for (let y = 3; y < 7; y++) if (hueco(x, y)) ctx.fillRect(bx + x, by + y, 1, 1);
      // piedra
      labrar().forEach((q) => { ctx.fillStyle = TONOS[q.t]; ctx.fillRect(bx + q.x, by + q.y, 1, 1); });
      // runas (se encienden en cascada de abajo arriba al abrirse; apagadas son rendijas oscuras)
      RUNAS.forEach((r, i) => {
        const g = GR[(hash(r[0], r[1]) * 4) | 0], fase = 0.5 + 0.5 * M2.sin(clock * 2.1 + i * 1.7), enc = ok ? lim(0, 1, a * 1.5 - (RUNAS.length - 1 - i) * 0.05) * (0.65 + 0.35 * fase) : 0;
        for (let k = 0; k < 6; k++) if (g[k]) {
          const px = bx + r[0] + (k % 2), py = by + r[1] + ((k / 2) | 0);
          ctx.fillStyle = enc > 0.05 ? hex(mez(col, '#ffffff', 0.12 + 0.3 * enc), 0.3 + 0.7 * enc) : 'rgba(26,18,38,0.85)'; ctx.fillRect(px, py, 1, 1);
        }
      });
      // clave del arco: gema del color del portal
      const gem = ok ? mez(col, '#ffffff', 0.35 + 0.35 * (0.5 + 0.5 * M2.sin(clock * 2.4))) : '#3a3150';
      ctx.fillStyle = '#2a1b30'; ctx.fillRect(bx + 12, by + 0, 4, 5); ctx.fillStyle = gem; ctx.fillRect(bx + 13, by + 1, 2, 3); if (ok) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(bx + 13, by + 1, 1, 1); }
      ctx.restore();
    },
    // 2) La LUZ: resplandor, brillo en el suelo y chispas. Va sobre todo lo demás (incluida la oscuridad nocturna). Con `j` decide cerrado/abierto.
    pintar(ctx, M, cam, VW, VH, clock, j, est) {
      ui.portales(M).forEach((p) => {
        const cx = M2.round(p.x * T + 8 - cam.x), by = M2.round(p.y * T + T - cam.y), cy = by - 15; if (cx < -40 || cy < -40 || cx > VW + 40 || cy > VH + 40) return;
        const s = estadoPortal(M, p, clock, j, est), a = lim(0, 1, s.a), col = p.portal.color || DEF, ok = s.ok;
        if (ok && s.lejos && s.prox > 0.4 && !s.cerca) { s.cerca = true; evento = 'portal_cerca'; } else if (s.prox < 0.2) s.cerca = false;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34); g.addColorStop(0, hex(col, 0.15 * a)); g.addColorStop(1, hex(col, 0)); ctx.fillStyle = g; ctx.fillRect(cx - 36, cy - 36, 72, 72);   // resplandor sobre el arco y lo que lo rodea
        const f = ctx.createRadialGradient(cx, by - 1, 1, cx, by - 1, 22); f.addColorStop(0, hex(col, 0.3 * a)); f.addColorStop(1, hex(col, 0));
        ctx.save(); ctx.translate(0, 0); ctx.fillStyle = f; ctx.fillRect(cx - 24, by - 9, 48, 18); ctx.restore();   // charco de luz en el suelo, delante de la base
        const n = ok ? 9 : 2;
        for (let i = 0; i < n; i++) {   // chispas que suben desde el hueco y se apagan (posición = función del reloj y del índice)
          const ph = ((clock * (0.35 + 0.3 * a) + i / n + hash(i, p.x) * 0.2) % 1), x = cx + M2.round(M2.sin(i * 7.3 + clock * 0.8) * (5 + ph * 3)), y = by - 6 - M2.round(ph * 28);
          ctx.fillStyle = hex(mez(col, '#ffffff', 0.7), (1 - ph) * (ok ? 0.55 + 0.4 * a : 0.12)); ctx.fillRect(x, y, 1, 1); if (ok && i % 3 === 0) ctx.fillRect(x, y - 1, 1, 1);
        }
        ctx.restore();
      });
    },
    // Sonido pendiente (una vez): 'portal_cerca' al acercarte a uno abierto. game.js lo reproduce.
    suena() { const e = evento; evento = null; return e; },
    // 3a) CARTEL flotante al acercarte: icono + nombre del portal; debajo, «destino» si se abre o el candado con lo que falta. `u` = píxeles de pantalla por píxel del texto; KS = por píxel de juego.
    etiqueta(uctx, M, cam, KS, u, W, H, clock, j, est) {
      if (!j || !G.drawPixelText || !G.pixelTextWidth) return;
      ui.portales(M).forEach((p) => {
        const s = estadoPortal(M, p, clock, j, est); if (s.d > CERCA + 8 || !s.lejos) { s.e = 0; return; }
        const dt = lim(0, 0.1, clock - (s.te === undefined ? clock : s.te)); s.te = clock; s.e = lim(0, 1, s.e + dt * 5); if (s.e < 0.02) return;
        const col = p.portal.color || DEF, rq = G.portales ? G.portales.comprobar(j, p.portal, est) : { ok: true, faltan: [] }, dimId = G.mundo && G.mundo.dimensiones.deMapa(p.destino.mapa), dd = dimId && G.dimensiones ? G.dimensiones.get(dimId) : null;
        const l1 = p.portal.nombre || (dd ? dd.nombre : 'Portal'), falta = rq.faltan.map((f) => f.replace(/ \(/g, ', ').replace(/\)/g, '')).join(' y '), l2 = rq.ok ? 'Pisa el arco para viajar' : 'Cerrado. Necesitas ' + falta;   // el texto de píxeles no tiene «:» ni paréntesis
        const base = (p.y * T + T - cam.y) * KS, tope = (p.y * T + T - AH - cam.y) * KS;
        const montar = (k) => {   // distribución del cartel con la unidad k (1 = el tamaño de los demás rótulos; si no cabe encima del arco se reduce una unidad)
          const ic = 7 * k, pad = 3 * k, lh = G.PIXEL_TEXT_HEIGHT * k + 2 * k, maxW = M2.min(W - 12 * k, 330), texto = [l1]; let cur = '';
          l2.split(' ').forEach((w2) => { const q = cur ? cur + ' ' + w2 : w2; if (G.pixelTextWidth(q, k) > maxW - ic - 3 * pad && cur) { texto.push(cur); cur = w2; } else cur = q; }); if (cur) texto.push(cur);
          return { k, ic, pad, lh, texto, ancho: M2.max.apply(null, texto.map((t) => G.pixelTextWidth(t, k))) + ic + 3 * pad, alto: texto.length * lh + 2 * pad - 2 * k };
        };
        let L = montar(u); if (tope - L.alto - 5 * u < 6 * u && u > 2) L = montar(u - 1);
        const k = L.k, ic = L.ic, pad = L.pad, lh = L.lh, texto = L.texto, ancho = L.ancho, alto = L.alto, nl1 = 1;
        let x = M2.round((p.x * T + 8 - cam.x) * KS - ancho / 2), y = M2.round(tope - alto - 5 * k);
        if (y < 4 * k) y = M2.round(base + 4 * k);   // sin sitio encima del arco: debajo
        x = lim(4 * k, W - ancho - 4 * k, x);
        uctx.save(); uctx.globalAlpha = s.e;
        const rect = (c, rx, ry, rw, rh) => { uctx.fillStyle = c; uctx.fillRect(rx, ry, rw, rh); };
        rect('#2a1b30', x + k, y, ancho - 2 * k, alto); rect('#2a1b30', x, y + k, ancho, alto - 2 * k);   // marco con esquinas cortadas (pixel art)
        rect(hex(col, rq.ok ? 0.95 : 0.5), x + k, y + k, ancho - 2 * k, alto - 2 * k); rect('#1c1230', x + 2 * k, y + 2 * k, ancho - 4 * k, alto - 4 * k);
        glifo(uctx, p.portal.icono, x + pad + k, y + pad + 1 * k, k, rq.ok ? mez(col, '#ffffff', 0.4) : '#9b94ad', '#2a1b30');
        texto.forEach((t, i) => G.drawPixelText(uctx, t, x + pad + ic + pad, y + pad + i * lh - k, k, i < nl1 ? '#fff9ee' : rq.ok ? mez(col, '#ffffff', 0.55) : '#ffb199', '#2a1b30'));
        if (!rq.ok) { const lx = x + pad + 2 * k, ly = y + pad + 9 * k; rect('#2a1b30', lx - k, ly - 1 * k, 7 * k, 7 * k); rect('#ffb199', lx, ly + 2 * k, 5 * k, 3 * k); rect('#ffb199', lx + k, ly, k, 2 * k); rect('#ffb199', lx + 3 * k, ly, k, 2 * k); rect('#ffb199', lx + k, ly - k, 3 * k, k); rect('#2a1b30', lx + 2 * k, ly + 3 * k, k, k); }   // candado
        uctx.restore();
      });
    },
    // Avisa de que el jugador acaba de cambiar de mapa: si cambia de DIMENSIÓN empieza el velo (nombre, icono y color de la nueva). Devuelve true si es un cambio de dimensión.
    entrar(mapaAntes, mapaAhora, clock) {
      const D = G.dimensiones; if (!D || !mapaAntes || !mapaAhora) return false;
      const a = D.deMapa(mapaAntes), b = D.deMapa(mapaAhora); if (!b || a === b) return false;
      const def = D.get(b); estado.desde = clock; estado.nombre = def ? def.nombre : b; estado.hasta = b;
      // el color y el icono del velo son los del portal que se ha cruzado (el de ida o, al volver, el del portal de la dimensión que se deja)
      let col = null, ico = ''; /* solo mira mapas YA cargados: el velo no debe volver a cargar una dimensión recién soltada */ try { const M = G.mundo; [mapaAntes, mapaAhora].forEach((id) => { if (col) return; const mp = M.mapas[id]; if (!mp) return; const q = mp.puertas.find((p) => p.portal && p.portal.color && p.destino && (p.destino.mapa === mapaAhora || p.destino.mapa === mapaAntes)); if (q) { col = q.portal.color; ico = q.portal.icono || ''; } }); } catch (x) { col = null; }
      estado.color = typeof col === 'string' && /^#[0-9a-fA-F]{6}$/.test(col) ? col : DEF; estado.icono = ico; return true;
    },
    enCurso(clock) { return estado.desde !== null && clock - estado.desde < DUR; },
    // 3b) VELO: iris que se abre desde el centro sobre un remolino del color del portal; el nombre de la dimensión aparece y se va. Devuelve el «cubrimiento» usado (1 = pantalla tapada, 0 = nada).
    velo(ctx, w, h, clock) {
      if (!ui.enCurso(clock)) { estado.desde = null; return 0; }
      const t = (clock - estado.desde) / DUR, a = t < 0.25 ? 1 : 1 - (t - 0.25) / 0.75, k = lim(0, 1, a), col = estado.color, diag = M2.hypot(w, h) / 2, u = M2.max(2, M2.round(M2.min(w, h) / 120));
      const apertura = diag * 1.08 * (1 - k) * (1 - k * 0.2) , cx = w / 2, cy = h / 2;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, w, h); if (apertura > 1) ctx.arc(cx, cy, apertura, 0, M2.PI * 2, true); ctx.clip('evenodd');   // región tapada = pantalla menos el iris
      ctx.fillStyle = hex(mez(col, '#0a0614', 0.55), 0.97); ctx.fillRect(0, 0, w, h);
      for (let arm = 0; arm < 7; arm++) { ctx.beginPath(); for (let r = 6; r < diag * 1.1; r += 8) { const an = arm * 0.8976 + r * 0.011 - clock * 2.4, x = cx + M2.cos(an) * r, y = cy + M2.sin(an) * r; if (r === 6) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.strokeStyle = hex(mez(col, '#ffffff', arm % 2 ? 0.5 : 0.15), 0.28); ctx.lineWidth = u * (arm % 2 ? 3 : 5); ctx.stroke(); }   // brazos del remolino
      const lz = ctx.createRadialGradient(cx, cy, 0, cx, cy, M2.max(40, diag * 0.7)); lz.addColorStop(0, hex(mez(col, '#ffffff', 0.7), 0.5)); lz.addColorStop(1, hex(col, 0)); ctx.fillStyle = lz; ctx.fillRect(0, 0, w, h);
      ctx.restore();
      if (apertura > 1) { ctx.save(); ctx.strokeStyle = hex(mez(col, '#ffffff', 0.6), 0.85 * k); ctx.lineWidth = u * 2; ctx.beginPath(); ctx.arc(cx, cy, apertura, 0, M2.PI * 2); ctx.stroke(); ctx.strokeStyle = hex(col, 0.35 * k); ctx.lineWidth = u * 6; ctx.stroke(); ctx.restore(); }   // aro de luz del iris
      const ta = t < 0.1 ? t / 0.1 : t < 0.55 ? 1 : lim(0, 1, 1 - (t - 0.55) / 0.3);
      if (ta > 0.01 && G.drawPixelText && G.pixelTextWidth) {
        ctx.save(); ctx.globalAlpha = ta; const k1 = u, k2 = u * 2, sub = 'Entras en', ico = 7 * k2 + k2, y0 = M2.round(h / 2 - (ico + 14 * u + 9 * k2) / 2);
        glifo(ctx, estado.icono, M2.round(w / 2 - 3.5 * k2), y0, k2, '#fff9ee', hex(mez(col, '#0a0614', 0.6), 1));
        const sw = G.pixelTextWidth(sub, k1), nw = G.pixelTextWidth(estado.nombre, k2);
        G.drawPixelText(ctx, sub, M2.round((w - sw) / 2), y0 + ico + 5 * u, k1, mez(col, '#ffffff', 0.7), '#2a1b30');
        G.drawPixelText(ctx, estado.nombre, M2.round((w - nw) / 2), y0 + ico + 5 * u + 11 * u, k2, '#fff9ee', '#2a1b30');
        ctx.restore();
      }
      return k;
    },
    reiniciar() { estado.desde = null; evento = null; Object.keys(vis).forEach((c) => { delete vis[c]; }); mapaVisto = ''; },
  });
})(typeof window !== 'undefined' ? window : globalThis);
