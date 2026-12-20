// guia_ui.js — GUÍA DEL JUGADOR · interfaz (v2.373). Solo LEE (G.guia.estado/objetivo) y pide órdenes (guia.seguir) por `api`: no guarda nada.
// Dos partes: 1) lo que se ve SIEMPRE en el juego: el cartel «OBJETIVO» (qué toca hacer ahora y cuánto falta) y una flecha dorada hacia la puerta que hay que cruzar · 2) el panel «Guía» (botón del HUD): todas las metas con sus pasos.
(function (root) {
  'use strict';
  const G = root.G, T = 16, M2 = Math, ORO = '#ffd27a', TINTA = '#2a1b30';
  const cache = { c: null, k: '' };

  // ── 1) CARTEL DE OBJETIVO Y FLECHA (sobre el lienzo de la interfaz; `KS` = píxeles de pantalla por píxel de juego, `u` = por píxel de texto) ──
  function flecha(c, x, y, ang, s) {   // triángulo dorado con borde, apuntando a `ang`
    c.save(); c.translate(x, y); c.rotate(ang); c.beginPath(); c.moveTo(0, s * 1.2); c.lineTo(s, -s * 0.7); c.lineTo(0, -s * 0.2); c.lineTo(-s, -s * 0.7); c.closePath();
    c.fillStyle = ORO; c.strokeStyle = TINTA; c.lineWidth = M2.max(2, s * 0.35); c.lineJoin = 'miter'; c.stroke(); c.fill(); c.restore();
  }
  function pintar(uctx, M, cam, KS, u, W, H, clock, est, j) {
    if (!G.guia || !j || !G.drawPixelText || est.combate) return;
    const o = G.guia.objetivo(est, j); if (!o) return;
    const p = o.paso, puerta = G.guia.puerta(M, p);
    // flecha hacia la puerta (encima de ella si se ve; en el borde de la pantalla apuntando hacia ella si no)
    let dist = 0;
    if (puerta) {
      const px = puerta.x * T + 8, py = puerta.y * T + 8; dist = M2.round(M2.hypot(px - j.x, py - j.y) / T);
      const alto = puerta.portal ? 33 : 12, sx = (px - cam.x) * KS, sy = (puerta.y * T - alto - cam.y) * KS, b = M2.sin(clock * 5) * 2 * u, s = 4 * u;
      if (dist > 1) {
        const vx = (px - cam.x) * KS, vy = (py - cam.y) * KS, visible = vx > s && vx < W - s && vy > s && vy < H - s;
        if (sx > s && sx < W - s && sy > s * 2 && sy < H - s * 2) flecha(uctx, sx, sy + b - 2 * u, M2.PI, s);
        else if (visible) flecha(uctx, vx, (puerta.y * T + T + 8 - cam.y) * KS - b, 0, s);   // la puerta se ve pero no cabe encima: la flecha va debajo, apuntando hacia arriba
        else { const cx = W / 2, cy = H / 2, dx = (px - cam.x) * KS - cx, dy = (py - cam.y) * KS - cy, k = M2.min((W / 2 - 3 * s) / M2.max(1, M2.abs(dx)), (H / 2 - 3 * s) / M2.max(1, M2.abs(dy))); flecha(uctx, cx + dx * k, cy + dy * k, M2.atan2(dy, dx) - M2.PI / 2 + M2.PI, s); }
      }
    }
    // cartel
    const k = M2.max(2, u - 1), pad = 3 * k, lh = G.PIXEL_TEXT_HEIGHT * k + 2 * k, maxW = M2.round(W * 0.6), x = 4 * k, y = 25 * k;   // por debajo del reloj
    const trozos = (t) => { const r = []; let cur = ''; t.split(' ').forEach((w) => { const q = cur ? cur + ' ' + w : w; if (G.pixelTextWidth(q, k) > maxW - 2 * pad && cur) { r.push(cur); cur = w; } else cur = q; }); if (cur) r.push(cur); return r; };
    const detalle = p.t === 'nivel' ? o.detalle : p.t === 'ir' ? (puerta ? (dist > 1 ? 'Sigue la flecha, a ' + dist + (dist === 1 ? ' paso' : ' pasos') : 'Cruza la puerta') : p.como) : p.como;
    const lineas = [['OBJETIVO. ' + o.meta, ORO]].concat(trozos(p.texto).map((t) => [t, '#fff9ee'])).concat(trozos(detalle || '').map((t) => [t, '#cdbff0']));
    const ancho = M2.max.apply(null, lineas.map((l) => G.pixelTextWidth(l[0], k))) + 2 * pad, barra = o.barra !== undefined ? 3 * k : 0, alto = lineas.length * lh + 2 * pad - 2 * k + (barra ? barra + 2 * k : 0);
    const dibuja = (c, ox, oy) => {
      c.fillStyle = TINTA; c.fillRect(ox + k, oy, ancho - 2 * k, alto); c.fillRect(ox, oy + k, ancho, alto - 2 * k);
      c.fillStyle = 'rgba(255,210,122,0.9)'; c.fillRect(ox + k, oy + k, ancho - 2 * k, k); c.fillStyle = '#1c1230'; c.fillRect(ox + k, oy + 2 * k, ancho - 2 * k, alto - 3 * k);
      lineas.forEach((l, i) => G.drawPixelText(c, l[0], ox + pad, oy + pad + i * lh - k, k, l[1], TINTA));
      if (barra) { const by = oy + alto - barra - 2 * k, bw = ancho - 2 * pad; c.fillStyle = '#3a3150'; c.fillRect(ox + pad, by, bw, barra); c.fillStyle = ORO; c.fillRect(ox + pad, by, M2.round(bw * o.barra), barra); }
    };
    uctx.save(); uctx.globalAlpha = 0.94;
    if (root.document) {   // el cartel se dibuja UNA vez en un lienzo y se copia cada cuadro (el texto de píxeles son cientos de rectángulos)
      const clave = k + '|' + ancho + '|' + alto + '|' + M2.round((o.barra || 0) * 200) + '|' + lineas.map((l) => l[0]).join('/');
      if (!cache.c || cache.k !== clave) { cache.c = cache.c || root.document.createElement('canvas'); cache.c.width = ancho; cache.c.height = alto; const cc = cache.c.getContext('2d'); cc.clearRect(0, 0, ancho, alto); dibuja(cc, 0, 0); cache.k = clave; }
      uctx.drawImage(cache.c, x, y);
    } else dibuja(uctx, x, y);
    uctx.restore();
  }

  // ── 2) PANEL «GUÍA» ──
  const d = root.document, el = (t, cls, txt) => { const e = d.createElement(t); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const P = { est: null, j: null, api: null, raiz: null };
  const CSS = '#guia{position:fixed;inset:0;z-index:8;display:flex;flex-direction:column;background:#1a1426;color:var(--ink,#fff9ee)}#guia[hidden]{display:none}#guia,#guia *{touch-action:pan-y}' +
    '#guia header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:calc(env(safe-area-inset-top,0px) + 12px) max(16px,env(safe-area-inset-right,0px)) 8px max(16px,env(safe-area-inset-left,0px))}' +
    '#guia h1{margin:0;font-size:22px;letter-spacing:.05em;color:var(--crema,#fff9ee);text-shadow:0 3px 0 var(--tinta,#2a1b30)}#guia header span{display:block;font-size:13px;opacity:.85}' +
    '#guia .x{width:44px;height:44px;flex:none;border:3px solid var(--tinta,#2a1b30);background:#3b2330;color:var(--ink,#fff9ee);font-size:20px}' +
    '#guia-l{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:4px max(16px,env(safe-area-inset-right,0px)) calc(env(safe-area-inset-bottom,0px) + 20px) max(16px,env(safe-area-inset-left,0px))}' +
    '.gu-c{margin:0 0 12px;padding:14px;background:#251d36;border:3px solid var(--tinta,#2a1b30);box-shadow:0 4px 0 rgba(0,0,0,.4)}.gu-c.s{border-color:#ffd27a}.gu-c.h{opacity:.75}' +
    '.gu-t{display:flex;align-items:center;gap:10px}.gu-t b{flex:1;font-size:17px}.gu-ch{flex:none;font-size:12px;padding:3px 8px;border:2px solid var(--tinta,#2a1b30);background:#3a3150}.gu-ch.s{background:#ffd27a;color:var(--tinta,#2a1b30)}.gu-ch.h{background:#3f8f6a}' +
    '.gu-p{margin:6px 0 10px;font-size:13px;opacity:.85;line-height:1.35}' +
    '.gu-s{display:flex;gap:10px;margin:0;padding:8px 0;border-top:2px solid rgba(0,0,0,.3)}.gu-s i{flex:none;width:22px;height:22px;display:flex;align-items:center;justify-content:center;border:2px solid var(--tinta,#2a1b30);background:#3a3150;font-style:normal;font-size:13px}' +
    '.gu-s.h i{background:#3f8f6a}.gu-s.a i{background:#ffd27a;color:var(--tinta,#2a1b30)}.gu-s div{flex:1;min-width:0}.gu-s b{display:block;font-size:14px}.gu-s small{display:block;font-size:12px;opacity:.85;margin-top:2px;line-height:1.35}.gu-s.h b{opacity:.7;text-decoration:line-through}' +
    '.gu-b{height:8px;margin-top:6px;background:#3a3150;border:2px solid var(--tinta,#2a1b30)}.gu-b span{display:block;height:100%;background:#ffd27a}' +
    '.gu-go{width:100%;min-height:44px;margin-top:10px;border:3px solid var(--tinta,#2a1b30);background:var(--oro,#f7d54a);color:var(--tinta,#2a1b30);font-size:15px;box-shadow:0 3px 0 rgba(0,0,0,.4)}.gu-go:disabled{background:#4a4f4c;color:#a9aea9;box-shadow:none}' +
    '.gu-d{margin:10px 0 0;font-size:13px;opacity:.9;line-height:1.35}';
  function raiz() {
    if (P.raiz) return P.raiz; const st = el('style'); st.textContent = CSS; d.head.appendChild(st);
    const r = el('div'); r.id = 'guia'; r.hidden = true; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'Guía del jugador');
    const h = el('header'), t = el('div'); t.appendChild(el('h1', null, 'GUÍA')); t.appendChild(el('span', null, 'Tus metas y cómo llegar a cada una')); h.appendChild(t);
    const x = el('button', 'x', '✕'); x.setAttribute('aria-label', 'Cerrar'); x.addEventListener('click', cerrar); h.appendChild(x); r.appendChild(h);
    const l = el('div'); l.id = 'guia-l'; r.appendChild(l); d.body.appendChild(r); return (P.raiz = r);
  }
  function pintarPanel() {
    const r = raiz(), l = r.querySelector('#guia-l'), e = G.guia.estado(P.est, P.j), y = l.scrollTop; l.textContent = '';
    const orden = e.metas.slice().sort((a, b) => (a.id === e.sigue ? -1 : b.id === e.sigue ? 1 : a.hecha - b.hecha));   // primero la que sigues, luego las pendientes y al final las conseguidas
    orden.forEach((m) => {
      const sig = m.id === e.sigue, c = el('div', 'gu-c' + (sig ? ' s' : '') + (m.hecha ? ' h' : '')), t = el('div', 'gu-t'); t.appendChild(el('b', null, m.nombre)); t.appendChild(el('span', 'gu-ch' + (m.hecha ? ' h' : sig ? ' s' : ''), m.hecha ? 'Conseguido' : sig ? 'Siguiendo' : 'Pendiente')); c.appendChild(t);
      c.appendChild(el('p', 'gu-p', m.para));
      if (m.hecha) { c.appendChild(el('p', 'gu-d', m.despues || '')); l.appendChild(c); return; }
      m.pasos.forEach((p, i) => {
        const s = el('div', 'gu-s' + (p.hecho ? ' h' : '') + (p.actual ? ' a' : '')); s.appendChild(el('i', null, p.hecho ? '✓' : String(i + 1)));
        const q = el('div'); q.appendChild(el('b', null, p.texto)); if (p.actual || !p.hecho) q.appendChild(el('small', null, p.como));
        if (p.actual && p.t === 'nivel') { const o = G.guia.objetivo(P.est, P.j); if (o && o.id === m.id && o.detalle) { q.appendChild(el('small', null, o.detalle)); const b = el('div', 'gu-b'), f = el('span'); f.style.width = M2.round(100 * o.barra) + '%'; b.appendChild(f); q.appendChild(b); } else { const nvl = G.entrenador.info(P.j); q.appendChild(el('small', null, 'Ahora eres nivel ' + nvl.nivel + '.')); } }
        s.appendChild(q); c.appendChild(s);
      });
      if (!sig) { const b = el('button', 'gu-go', 'Seguir esta meta'); b.addEventListener('click', () => { P.api.seguir(m.id); pintarPanel(); }); c.appendChild(b); }
      else c.appendChild(el('p', 'gu-d', 'Esta es tu meta actual: su objetivo y la flecha dorada te acompañan en el juego.'));
      l.appendChild(c);
    });
    l.scrollTop = y;
  }
  function abrir(est, j, opc) { P.est = est; P.j = j; P.api = opc.api; pintarPanel(); raiz().hidden = false; return true; }
  function cerrar() { if (P.raiz) P.raiz.hidden = true; const b = d.getElementById('rbtn'); if (b) b.blur(); }
  G.guiaUI = { pintar, abrir, cerrar, abierto: () => !!(P.raiz && !P.raiz.hidden) };
})(typeof window !== 'undefined' ? window : globalThis);
