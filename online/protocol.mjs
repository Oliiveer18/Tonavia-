// Contrato de la sala privada. No confía en el identificador de jugador del cliente.
export const PROTOCOL = 'tonavia-v1';
export const ROLES = ['oli', 'lali'];
export const MAX_SAVE = 1_500_000;
export const MAX_WORLD = 2_500_000;
export const MAX_MSG = 3_000_000;
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const keyPattern = /^[a-f0-9]{64}$/;
export function roleFor(protocols, env) {
  const values = String(protocols || '').split(',').map(s => s.trim());
  if (!values.includes(PROTOCOL)) return null;
  const keys = values.filter(s => s.startsWith('key.'));
  if (keys.length !== 1) return null;
  const key = keys[0].slice(4);
  if (!keyPattern.test(key) || !keyPattern.test(env.OLI_KEY || '') ||
      !keyPattern.test(env.LALI_KEY || '') || env.OLI_KEY === env.LALI_KEY) return null;
  const eq = (a,b) => { let n = 0; for (let i=0;i<64;i++) n |= a.charCodeAt(i)^b.charCodeAt(i); return n===0; };
  return eq(key, env.OLI_KEY) ? 'oli' : eq(key, env.LALI_KEY) ? 'lali' : null;
}
export function parse(text) {
  if (typeof text !== 'string' || text.length > MAX_MSG) return null;
  try { const m = JSON.parse(text); return object(m) ? m : null; } catch { return null; }
}
export function validSave(m, role, seed) {
  const d=m.data;
  return object(d) && d.v===2 && d.semilla===seed && object(d.jugadores) &&
    Object.keys(d.jugadores).length===1 && object(d.jugadores[role]) &&
    object(d.dim) && Number.isFinite(d.reloj) && d.reloj>=0 && d.reloj<1e9 &&
    Number.isInteger(m.rev) && m.rev>=0 && /^[a-f0-9]{32}$/.test(m.id||'') &&
    JSON.stringify(d).length<=MAX_SAVE;
}
export function packetKind(m, role, isHost) {
  if (!object(m) || ![1,2].includes(m.v)) return null;
  if (!m.k) return m.id===role && typeof m.mapa==='string' && m.mapa.length<=160 &&
    Number.isFinite(m.x) && Number.isFinite(m.y) && m.x>=0 && m.y>=0 &&
    m.x<=100000 && m.y<=100000 && ['up','down','left','right'].includes(m.dir) &&
    JSON.stringify(m).length<=40000 ? 'position' : null;
  if (m.k==='prg' || m.k==='san') return m.v===1 && JSON.stringify(m).length<=400000 ? 'personal' : null;
  if (m.k==='ago') return !isHost && m.v===1 && object(m.o) && JSON.stringify(m).length<=10000 ? 'action' : null;
  if ((m.k==='ag'||m.k==='agd') && isHost && m.v===1 && typeof m.s==='string' &&
    m.s.length<=MAX_WORLD && Number.isInteger(m.n) && m.n>=0 &&
    Number.isFinite(m.r) && m.r>=0 && m.r<1e9 &&
    (m.k==='ag' || /^[a-z][a-z0-9_]{0,23}$/.test(m.d||''))) {
    return 'world';
  }
  return null;
}
