// guia.js — GUÍA DEL JUGADOR (v2.373). PURO: sin DOM, sin azar, sin relojes. Dice, para cada meta del juego (El Cruce, el Santuario, Carbuna, las Profundidades…), CÓMO LLEGAR: qué falta (nivel de entrenador),
// adónde ir y qué puerta cruzar, paso a paso, para que el jugador nunca esté perdido. El contenido son DATOS (datos/guia.json, guía: docs/GUIA_METAS.md); aquí solo se calcula el estado a partir del jugador.
// Lo que se recuerda vive en las marcas de progreso (est.marcas, serializables): «guia.dim_<dim>» y «guia.mapa_<id>» (haber estado) y «guia.sigue» (qué meta sigue el jugador). Se escriben con las órdenes
// «guia.visto» y «guia.seguir» (nada se cambia desde la interfaz).
(function (root) {
  'use strict';
  const G = (root.G = root.G || {});
  const D = (G.DATOS && G.DATOS.guia) || (typeof require === 'function' ? require('../datos/guia.json') : null);
  const METAS = D && Array.isArray(D.metas) ? D.metas : [], por = {}; METAS.forEach((m) => { por[m.id] = m; });
  const DIM = 'tonavia', limpio = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);
  const claveDim = (d) => 'guia.dim_' + limpio(d), claveMapa = (m) => 'guia.mapa_' + limpio(m);
  const dimDe = (mapa) => (G.dimensiones ? G.dimensiones.deMapa(mapa) : 'tonavia');
  const nivel = (j) => (G.entrenador && j ? G.entrenador.nivel(j) : 1);
  const meta = (id) => por[id] || null;

  // Pasos completos de una meta: los de las metas de las que depende («antes») y luego los suyos. Sin ciclos.
  function pasos(m, vistos) {
    vistos = vistos || {}; if (!m || vistos[m.id]) return []; vistos[m.id] = 1; let r = [];
    (m.antes || []).forEach((a) => { r = r.concat(pasos(por[a], vistos)); }); return r.concat(m.pasos || []);
  }
  const tiene = (est, j, c) => !!est && !!G.marcas && G.marcas.tiene(est, j, DIM, c);
  // ¿Se ha conseguido la meta? (haber estado, tener hogar, récord…)
  function logrado(est, j, m) {
    const l = m && m.logro; if (!l || !j) return false;
    if (l.t === 'dim') return dimDe(j.mapa) === l.dim || tiene(est, j, claveDim(l.dim));
    if (l.t === 'mapa') return j.mapa === l.mapa || tiene(est, j, claveMapa(l.mapa));
    if (l.t === 'santuario') return !!G.santuario && !!est && !!G.santuario.rec(est, j.id, false);
    if (l.t === 'prof') return ((j.prof && j.prof.record) | 0) >= (l.n || 1);
    return false;
  }
  // Posición del jugador en el camino: índice del último paso «ir» que se hace desde el mapa donde está (−1 = fuera del camino).
  function donde(ps, j) { let k = -1; ps.forEach((p, i) => { if (p.t === 'ir' && p.mapa === j.mapa) k = i; }); return k; }
  // Estado de una meta para este jugador → { id, nombre, icono, para, despues, hecha, pasos:[{ …paso, hecho, actual }], actual: paso|null }
  function estadoMeta(est, j, m) {
    const ps = pasos(m), hecha = logrado(est, j, m), k = donde(ps, j), nv = nivel(j);
    let actual = -1;
    if (!hecha) {
      const tope = k >= 0 ? k : ps.findIndex((p) => p.t === 'ir');   // fuera del camino solo cuentan los niveles anteriores al primer viaje
      for (let i = 0; i <= (tope < 0 ? ps.length - 1 : tope) && actual < 0; i++) if (ps[i].t === 'nivel' && nv < ps[i].n) actual = i;
      if (actual < 0) actual = k >= 0 ? k : -2;   // -2: no estás en el camino (te dice a dónde volver)
    }
    const lista = ps.map((p, i) => Object.assign({}, p, { hecho: hecha || (p.t === 'nivel' ? nv >= p.n : k >= 0 && i < k), actual: i === actual }));
    let act = actual >= 0 ? lista[actual] : null;
    if (actual === -2) { const p0 = ps.find((p) => p.t === 'ir'); act = p0 ? { t: 'volver', mapa: p0.mapa, lugar: p0.lugar, texto: 'Vuelve a ' + p0.lugar, como: 'Sal del edificio o recorre el camino hasta ' + p0.lugar + '.', actual: true } : null; }
    return { id: m.id, nombre: m.nombre, icono: m.icono, para: m.para, despues: m.despues, hecha, pasos: lista, actual: act };
  }
  // Todas las metas + la que sigue el jugador (la elegida o, si no, la primera sin conseguir).
  function estado(est, j) {
    const metas = METAS.map((m) => estadoMeta(est, j, m)), v = est && G.marcas && j ? G.marcas.valor(est, j, DIM, 'guia.sigue') : 0, elegida = v > 0 && metas[v - 1] && !metas[v - 1].hecha ? metas[v - 1].id : null;
    const sigue = elegida || (metas.find((q) => !q.hecha) || {}).id || null; return { metas, sigue };
  }
  // El objetivo que se muestra siempre en pantalla: { meta, paso, nivel? } o null si todo está conseguido.
  function objetivo(est, j) {
    if (!j) return null; const e = estado(est, j), m = e.metas.find((q) => q.id === e.sigue); if (!m || !m.actual) return null;
    const p = m.actual, o = { meta: m.nombre, id: m.id, paso: p };
    if (p.t === 'nivel' && G.entrenador) { const i = G.entrenador.info(j); o.detalle = 'Nivel ' + i.nivel + ' de ' + p.n + ', te faltan ' + Math.max(0, G.entrenador.xpPara(p.n) - i.xp) + ' de experiencia'; o.barra = Math.max(0, Math.min(1, i.xp / Math.max(1, G.entrenador.xpPara(p.n)))); }
    return o;
  }
  // Puerta del mapa M que hay que cruzar en este paso (o null).
  function puerta(M, p) { return p && p.t === 'ir' && M && p.mapa === M.id && M.puertas ? M.puertas.find((q) => q.id === p.puerta) || null : null; }
  const nombresDe = () => METAS.map((m) => m.id);
  // Órdenes (módulo «guia»): recordar dónde se ha estado y qué meta se sigue.
  function registrar() {
    const mo = G.motor; if (!mo || !mo.ordenes || mo.ordenes.existe('guia.visto')) return;
    mo.ordenes.registrar('guia.visto', { aplicar(est, j) {
      METAS.forEach((m) => { const l = m.logro; if (!l) return; if (l.t === 'dim' && dimDe(j.mapa) === l.dim) G.marcas.dar(est, j, DIM, claveDim(l.dim)); if (l.t === 'mapa' && j.mapa === l.mapa) G.marcas.dar(est, j, DIM, claveMapa(l.mapa)); });
    } });
    mo.ordenes.registrar('guia.seguir', {
      validar(est, j, o) { return typeof o.meta === 'string' && por[o.meta] ? (logrado(est, j, por[o.meta]) ? 'Esa meta ya está conseguida' : null) : 'Meta desconocida'; },
      aplicar(est, j, o) { G.marcas.dar(est, j, DIM, 'guia.sigue', METAS.findIndex((m) => m.id === o.meta) + 1); },
    });
  }
  G.guia = { METAS, meta, pasos, logrado, estado, estadoMeta, objetivo, puerta, nombresDe, claveDim, claveMapa, registrar };
  registrar();
  if (typeof module !== 'undefined' && module.exports) module.exports = G.guia;
})(typeof window !== 'undefined' ? window : globalThis);
