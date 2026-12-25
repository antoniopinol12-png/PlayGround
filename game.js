(() => {
'use strict';

/* ============================================================
   Valle Etheria — RPG 2D de criaturas
   Todo el arte se dibuja con formas y píxeles (sin imágenes externas).
   ============================================================ */

const $ = id => document.getElementById(id);
const errorBox = $('errorDisplay');
let lastErrorText = '';
function boxSignature(text) { return text.slice(0, 300); }
function showError(err) {
  try {
    const text = (err && (err.stack || err.message)) ? String(err.stack || err.message) : String(err);
    if (boxSignature(text) === lastErrorText) return;
    lastErrorText = boxSignature(text);
    errorBox.style.display = 'block';
    errorBox.textContent = 'Error del juego:\n' + text;
  } catch (_) { /* nada */ }
}
window.addEventListener('error', ev => showError(ev.error || ev.message || 'Error desconocido'));
window.addEventListener('unhandledrejection', ev => showError(ev.reason || 'Promesa rechazada'));

const worldCanvas = $('worldCanvas');
const wctx = worldCanvas.getContext('2d');
const battleCanvas = $('battleCanvas');
const bctx = battleCanvas.getContext('2d');
let VIEW_W = Math.max(1, window.innerWidth);
let VIEW_H = Math.max(1, window.innerHeight);
wctx.imageSmoothingEnabled = false;
bctx.imageSmoothingEnabled = false;

const T = 32, COLS = 72, ROWS = 48, WW = COLS * T, WH = ROWS * T;
const SAVE_KEY = 'valle_etheria_save_v2';
const MAX_TEAM = 4, MAX_LEVEL = 20;
const START_TX = 38, START_TY = 29;
const START_X = START_TX * T + T / 2;
const START_Y = START_TY * T + T / 2;

/* ---------- utilidades ---------- */
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function num(v, fallback) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return Math.abs(h ^ (h >>> 16));
}
function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function randRange(a, b) { return a + Math.random() * (b - a); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function esc(s) { return String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }
function tc(tx, ty) { return { x: tx * T + T / 2, y: ty * T + T / 2 }; }
function pct(a, b) { return b > 0 ? clamp(Math.round(a / b * 100), 0, 100) : 0; }
function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}

/* ---------- tipos y movimientos ---------- */
const TYPE_NAMES = { plant: 'PLANTA', fire: 'FUEGO', water: 'AGUA', normal: 'NORMAL' };
const TYPE_STRONG = { plant: 'Agua', fire: 'Planta', water: 'Fuego', normal: '—' };
const TYPE_WEAK = { plant: 'Fuego', fire: 'Agua', water: 'Planta', normal: '—' };
const TYPE_CHART = { plant: 'water', fire: 'plant', water: 'fire' };
function typeMult(atkType, defType) {
  if (TYPE_CHART[atkType] === defType) return 1.5;
  if (TYPE_CHART[defType] === atkType) return 2 / 3;
  return 1;
}

const MOVES = {
  placaje:  { name: 'Placaje',     type: 'normal', power: 11, acc: 100 },
  zarpazo:  { name: 'Zarpazo',     type: 'normal', power: 11, acc: 100 },
  mordisco: { name: 'Mordisco',    type: 'normal', power: 12, acc: 95 },
  hoja:     { name: 'Hoja Filo',   type: 'plant',  power: 11, acc: 100 },
  danza:    { name: 'Danza Hoja',  type: 'plant',  power: 15, acc: 90 },
  drenaje:  { name: 'Drenaje',     type: 'plant',  power: 8,  acc: 100, drain: 0.4 },
  espora:   { name: 'Espora',      type: 'plant',  power: 10, acc: 100 },
  chispa:   { name: 'Chispa',      type: 'fire',   power: 11, acc: 100 },
  garra:    { name: 'Garra Ígnea', type: 'fire',   power: 15, acc: 90 },
  rafaga:   { name: 'Ráfaga',      type: 'fire',   power: 12, acc: 100 },
  ascua:    { name: 'Ascua',       type: 'fire',   power: 8,  acc: 100 },
  burbuja:  { name: 'Burbujas',    type: 'water',  power: 11, acc: 100 },
  oleaje:   { name: 'Oleaje',      type: 'water',  power: 14, acc: 90 },
  chorro:   { name: 'Chorro',      type: 'water',  power: 12, acc: 100 }
};

/* ---------- especies ---------- */
const SPECIES = {
  sprig:   { name: 'Brotil',   type: 'plant', sprite: 'sprig',   moves: ['hoja', 'danza', 'zarpazo', 'drenaje'], hp: 24, hpG: 8, atk: 12, def: 10,
             evolveTo: 'sprig2', evolveLvl: 7, starter: true,
             desc: 'Un brote valiente. Sus hojas nunca se rinden.' },
  sprig2:  { name: 'Floreón',  type: 'plant', sprite: 'sprig2',  moves: ['hoja', 'danza', 'zarpazo', 'drenaje'], hp: 30, hpG: 9, atk: 16, def: 13 },
  ember:   { name: 'Cendrix',  type: 'fire',  sprite: 'ember',   moves: ['chispa', 'garra', 'zarpazo', 'ascua'], hp: 22, hpG: 8, atk: 14, def: 9,
             evolveTo: 'ember2', evolveLvl: 7, starter: true,
             desc: 'Curioso y fogoso. Su cola chisporrotea al emocionarse.' },
  ember2:  { name: 'Piroleón', type: 'fire',  sprite: 'ember2',  moves: ['chispa', 'garra', 'zarpazo', 'ascua'], hp: 28, hpG: 9, atk: 18, def: 12 },
  bubble:  { name: 'Gotita',   type: 'water', sprite: 'bubble',  moves: ['burbuja', 'oleaje', 'placaje', 'chorro'], hp: 26, hpG: 8, atk: 12, def: 11,
             evolveTo: 'bubble2', evolveLvl: 7, starter: true,
             desc: 'Tranquila como un charco, fuerte como la marea.' },
  bubble2: { name: 'Marcor',   type: 'water', sprite: 'bubble2', moves: ['burbuja', 'oleaje', 'placaje', 'chorro'], hp: 32, hpG: 9, atk: 16, def: 15 },
  moss:    { name: 'Musguito', type: 'plant', sprite: 'moss',    moves: ['espora', 'hoja', 'placaje', 'drenaje'], hp: 24, hpG: 7, atk: 11, def: 11,
             evolveTo: 'moss2', evolveLvl: 8 },
  moss2:   { name: 'Boskor',   type: 'plant', sprite: 'moss2',   moves: ['espora', 'hoja', 'placaje', 'drenaje'], hp: 30, hpG: 8, atk: 15, def: 15 },
  fenne:   { name: 'Brasecito', type: 'fire', sprite: 'fenne',   moves: ['chispa', 'rafaga', 'mordisco', 'ascua'], hp: 22, hpG: 7, atk: 13, def: 8,
             evolveTo: 'fenne2', evolveLvl: 8 },
  fenne2:  { name: 'Fénixco',  type: 'fire',  sprite: 'fenne2',  moves: ['chispa', 'rafaga', 'mordisco', 'ascua'], hp: 28, hpG: 8, atk: 17, def: 11 },
  fin:     { name: 'Aletasol', type: 'water', sprite: 'fin',     moves: ['burbuja', 'oleaje', 'placaje', 'chorro'], hp: 25, hpG: 7, atk: 12, def: 10,
             evolveTo: 'fin2', evolveLvl: 8 },
  fin2:    { name: 'Titanfin', type: 'water', sprite: 'fin2',    moves: ['burbuja', 'oleaje', 'placaje', 'chorro'], hp: 32, hpG: 8, atk: 16, def: 14 }
};
const STARTERS = ['sprig', 'ember', 'bubble'];
function sp(c) { return SPECIES[c.id]; }
function maxHpOf(c) { const s = sp(c); return s.hp + s.hpG * c.lvl; }
function atkOf(c) { return sp(c).atk + c.lvl; }
function defOf(c) { return sp(c).def + c.lvl; }
function xpNeed(lvl) { return 30 + lvl * 10; }
function createCreature(id, lvl = 5, xp = 0) {
  const c = { id, lvl: clamp(Math.floor(lvl), 1, MAX_LEVEL), xp: Math.max(0, Math.floor(xp)), hp: 0 };
  c.hp = maxHpOf(c);
  return c;
}
function normalizeCreature(raw) {
  if (!raw || !SPECIES[raw.id]) return null;
  const lvl = clamp(Math.floor(num(raw.lvl, 5)), 1, MAX_LEVEL);
  const c = createCreature(raw.id, lvl, Math.max(0, Math.floor(num(raw.xp, 0))));
  c.hp = clamp(Math.floor(num(raw.hp, c.hp)), 0, c.hp);
  return c;
}

/* ---------- estado y guardado ---------- */
function createState(starterId) {
  const s = {
    v: 1,
    player: { x: START_X, y: START_Y, dir: 'down' },
    team: [createCreature(starterId, 5)],
    items: { seed: 4, potion: 3, berry: 2 },
    coins: 20,
    guardians: { cave: false, forest: false, lake: false },
    flags: { pickups: [], won: false },
    time: 0
  };
  return s;
}
function normalizeState(raw) {
  if (!raw || raw.v !== 1 || !Array.isArray(raw.team)) return null;
  const team = raw.team.map(normalizeCreature).filter(Boolean).slice(0, MAX_TEAM);
  if (!team.length) return null;
  const px = num(raw.player && raw.player.x, START_X), py = num(raw.player && raw.player.y, START_Y);
  return {
    v: 1,
    player: {
      x: Number.isFinite(px) ? clamp(px, 0, WW) : START_X,
      y: Number.isFinite(py) ? clamp(py, 0, WH) : START_Y,
      dir: ['up', 'down', 'left', 'right'].includes(raw.player && raw.player.dir) ? raw.player.dir : 'down'
    },
    team,
    items: {
      seed: clamp(Math.floor(num(raw.items && raw.items.seed, 4)), 0, 99),
      potion: clamp(Math.floor(num(raw.items && raw.items.potion, 3)), 0, 99),
      berry: clamp(Math.floor(num(raw.items && raw.items.berry, 2)), 0, 99)
    },
    coins: clamp(Math.floor(num(raw.coins, 20)), 0, 9999),
    guardians: {
      cave: !!(raw.guardians && raw.guardians.cave),
      forest: !!(raw.guardians && raw.guardians.forest),
      lake: !!(raw.guardians && raw.guardians.lake)
    },
    flags: {
      pickups: raw.flags && Array.isArray(raw.flags.pickups) ? raw.flags.pickups.filter(x => typeof x === 'string') : [],
      won: !!(raw.flags && raw.flags.won)
    },
    time: Math.max(0, num(raw.time, 0))
  };
}
function readSave() {
  try {
    const txt = localStorage.getItem(SAVE_KEY);
    if (!txt) return null;
    return normalizeState(JSON.parse(txt));
  } catch (err) { return null; }
}
function saveGame(silent) {
  try {
    const payload = Object.assign({}, state, { savedAt: Date.now(), time: Math.floor(state.time) });
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    if (!silent) showToast('Partida guardada ✓');
    return true;
  } catch (err) {
    if (!silent) showToast('No se pudo guardar la partida');
    return false;
  }
}
function guardianCount() { return ['cave', 'forest', 'lake'].filter(k => state.guardians[k]).length; }
function healTeam(stateRef) { (stateRef || state).team.forEach(c => { c.hp = maxHpOf(c); }); }
function guardRewardCoins(id) { return { cave: 35, forest: 50, lake: 70 }[id] || 35; }
function guardRewardXp(id) { return { cave: 100, forest: 130, lake: 160 }[id] || 100; }

/* ============================================================
   SPRITES PIXEL ART (16x16, generados con formas de colores)
   ============================================================ */
const SPRITES = {};
function pBlob(P, cx, cy, rx, ry, col) {
  const y0 = Math.ceil(cy - ry), y1 = Math.floor(cy + ry);
  for (let y = y0; y < y1; y++) {
    const t = (y + 0.5 - cy) / ry;
    if (Math.abs(t) >= 1) continue;
    const half = Math.sqrt(1 - t * t) * rx;
    const xa = Math.round(cx - half), xb = Math.round(cx + half);
    if (xb > xa) P(xa, y, xb - xa, 1, col);
  }
}
function pEye(P, x, y) {
  P(x, y, 2, 2, '#17243b');
  P(x, y, 1, 1, '#fff8ea');
}
function buildSprites() {
  const defs = {
    sprig(P) {
      P(2, 12, 5, 2, '#1b3527'); P(9, 12, 5, 2, '#1b3527');
      pBlob(P, 8, 9.6, 6.6, 6.2, '#1b3527'); pBlob(P, 8, 9.6, 5.7, 5.4, '#58be5a');
      pBlob(P, 7.2, 11.7, 3.5, 2.8, '#a5e587');
      P(7, 1, 2, 5, '#2c7e46'); P(5, 2, 3, 2, '#8fe07b'); P(8, 2, 3, 2, '#8fe07b');
      P(4, 1, 2, 2, '#58be5a'); P(10, 1, 2, 2, '#58be5a'); P(7, 0, 2, 2, '#f6d65a');
      pEye(P, 4, 8); pEye(P, 10, 8);
      P(3, 10, 2, 1, '#f49a9a'); P(11, 10, 2, 1, '#f49a9a'); P(7, 10, 2, 1, '#1b3527');
    },
    sprig2(P) {
      P(1, 12, 5, 2, '#143024'); P(10, 12, 5, 2, '#143024');
      P(2, 13, 4, 2, '#143024'); P(10, 13, 4, 2, '#143024');
      pBlob(P, 8, 9.6, 7, 6.3, '#143024'); pBlob(P, 8, 9.6, 6.1, 5.5, '#3f9e55');
      pBlob(P, 7.5, 11.8, 4, 2.8, '#8fd88a');
      P(5, 0, 3, 3, '#ff8fab'); P(8, 1, 3, 3, '#ff8fab'); P(4, 2, 2, 2, '#ffb3c4'); P(10, 2, 2, 2, '#ffb3c4');
      P(7, 0, 2, 2, '#f6c94e'); P(6, 3, 4, 2, '#2f8548'); P(1, 8, 3, 2, '#2f8548'); P(12, 8, 3, 2, '#2f8548');
      pEye(P, 4, 8); pEye(P, 10, 8);
      P(3, 10, 2, 1, '#ffb3c4'); P(11, 10, 2, 1, '#ffb3c4'); P(7, 10, 2, 1, '#143024');
      P(6, 6, 1, 1, '#f6e27a'); P(9, 6, 1, 1, '#f6e27a');
    },
    moss(P) {
      P(3, 13, 3, 2, '#3b2a1e'); P(10, 13, 3, 2, '#3b2a1e');
      pBlob(P, 8, 10, 5.3, 4.6, '#3b2a1e'); pBlob(P, 8, 10.2, 4.4, 3.9, '#a07a4f');
      pBlob(P, 8, 11.5, 2.7, 2.2, '#e7c98f');
      pBlob(P, 5.5, 5.2, 3.4, 2.9, '#255c35'); pBlob(P, 10.5, 5.2, 3.4, 2.9, '#255c35'); pBlob(P, 8, 4.6, 4.4, 2.7, '#255c35');
      pBlob(P, 5.2, 4.8, 2.4, 1.9, '#62b860'); pBlob(P, 10.2, 4.8, 2.5, 1.9, '#62b860'); pBlob(P, 7.8, 4.1, 2.8, 1.6, '#86d874');
      P(4, 5, 1, 1, '#f6d65a'); P(8, 3, 1, 1, '#f6d65a'); P(11, 5, 1, 1, '#f6d65a');
      P(8, 1, 1, 2, '#f6d65a');
      pEye(P, 5, 9); pEye(P, 10, 9); P(7, 11, 2, 1, '#3b2a1e');
    },
    moss2(P) {
      P(2, 13, 4, 2, '#33231a'); P(10, 13, 4, 2, '#33231a');
      pBlob(P, 8, 10, 5.0, 4.8, '#33231a'); pBlob(P, 8, 10, 4.2, 4.1, '#8d5e38');
      P(5, 8, 1, 5, '#6d4528'); P(9, 9, 1, 4, '#6d4528');
      P(1, 8, 4, 2, '#1f5234'); P(11, 8, 4, 2, '#1f5234'); P(0, 7, 3, 2, '#2d7542'); P(13, 7, 3, 2, '#2d7542');
      pBlob(P, 8, 4.2, 7, 3.8, '#173f2b'); pBlob(P, 8, 4.2, 6.1, 3.1, '#3d9953');
      pBlob(P, 5, 3.2, 2.8, 1.8, '#6cc66c'); pBlob(P, 10.5, 3.4, 2.8, 1.8, '#55b35e'); pBlob(P, 8, 2.3, 2.8, 1.4, '#82d67a');
      P(3, 4, 1, 1, '#f6d65a'); P(7, 1, 1, 1, '#f6d65a'); P(12, 4, 1, 1, '#f6d65a');
      P(4, 8, 3, 2, '#fff8e8'); P(9, 8, 3, 2, '#fff8e8');
      P(5, 8, 2, 2, '#17243b'); P(10, 8, 2, 2, '#17243b'); P(5, 8, 1, 1, '#fff'); P(10, 8, 1, 1, '#fff');
      P(7, 10, 2, 1, '#33231a');
    },
    ember(P) {
      P(12, 10, 2, 3, '#c8482f'); P(11, 8, 2, 3, '#f07a3a'); P(11, 5, 3, 3, '#ffb02e');
      P(12, 3, 2, 3, '#ffd45c'); P(12, 6, 1, 2, '#fff2b0'); P(13, 8, 2, 2, '#c8482f');
      P(2, 13, 4, 2, '#6e251b'); P(10, 13, 4, 2, '#6e251b');
      pBlob(P, 8, 10.2, 5, 4.3, '#6e251b'); pBlob(P, 8, 10.3, 4.2, 3.6, '#f07a3a'); pBlob(P, 8, 11.6, 2.7, 2.0, '#ffd45c');
      P(2, 2, 3, 5, '#6e251b'); P(3, 2, 2, 4, '#f07a3a'); P(3, 3, 1, 2, '#ffd45c');
      P(11, 2, 3, 5, '#6e251b'); P(11, 2, 2, 4, '#f07a3a'); P(12, 3, 1, 2, '#ffd45c');
      pBlob(P, 8, 6.5, 5.2, 4.2, '#6e251b'); pBlob(P, 8, 6.5, 4.4, 3.5, '#f58a3f');
      P(7, 2, 2, 2, '#ffd45c');
      pEye(P, 4, 6); pEye(P, 10, 6);
      P(3, 8, 2, 1, '#ffd45c'); P(11, 8, 2, 1, '#ffd45c'); P(7, 8, 3, 1, '#ffe5a3'); P(8, 9, 1, 1, '#6e251b');
    },
    ember2(P) {
      P(13, 10, 2, 2, '#b93a28'); P(13, 7, 2, 3, '#f6c94e'); P(12, 5, 3, 3, '#f07a3a'); P(13, 4, 2, 2, '#ffd45c'); P(13, 8, 1, 1, '#fff2b0');
      P(1, 13, 4, 2, '#5e1f15'); P(11, 13, 4, 2, '#5e1f15');
      pBlob(P, 8, 10.4, 5.6, 4.2, '#5e1f15'); pBlob(P, 8, 10.5, 4.8, 3.5, '#ee6c33'); pBlob(P, 8, 11.8, 3.2, 2.0, '#ffd45c');
      P(10, 9, 1, 3, '#c24723'); P(6, 9, 1, 3, '#c24723');
      pBlob(P, 8, 6.0, 6.6, 5.6, '#8c2b1e'); pBlob(P, 8, 6.0, 5.9, 4.9, '#f6c94e');
      P(6, 0, 2, 3, '#f6c94e'); P(9, 0, 2, 2, '#f6c94e'); P(2, 2, 2, 3, '#f6c94e'); P(12, 2, 2, 3, '#f6c94e');
      P(3, 1, 1, 2, '#f07a3a'); P(12, 1, 1, 2, '#f07a3a');
      pBlob(P, 8, 7.2, 4.2, 3.4, '#8c2b1e'); pBlob(P, 8, 7.2, 3.5, 2.7, '#f58a3f'); pBlob(P, 8, 8.6, 2.3, 1.3, '#ffe5a3');
      P(3, 4, 2, 2, '#8c2b1e'); P(11, 4, 2, 2, '#8c2b1e');
      P(4, 5, 3, 1, '#5e1f15'); P(10, 5, 3, 1, '#5e1f15');
      pEye(P, 4, 6); pEye(P, 10, 6);
      P(8, 8, 2, 1, '#8c2b1e'); P(6, 9, 1, 2, '#fff8e8'); P(10, 9, 1, 2, '#fff8e8');
    },
    bubble(P) {
      P(3, 13, 10, 2, '#1a466f'); P(5, 14, 6, 1, '#2b6fb0');
      P(7, 0, 2, 2, '#1a466f'); P(6, 1, 4, 4, '#1a466f');
      pBlob(P, 8, 9.8, 6.2, 5.6, '#1a466f'); pBlob(P, 8, 9.8, 5.3, 4.8, '#4fa7e0');
      P(7, 0, 2, 3, '#4fa7e0'); P(6, 2, 4, 3, '#4fa7e0');
      P(4, 5, 2, 2, '#b9e6ff'); P(3, 7, 1, 2, '#b9e6ff');
      pBlob(P, 8, 11.3, 3.4, 2.4, '#c9efff');
      pEye(P, 4, 8); pEye(P, 10, 8);
      P(3, 11, 2, 1, '#f6a6b4'); P(11, 11, 2, 1, '#f6a6b4'); P(7, 10, 2, 1, '#1a466f');
    },
    bubble2(P) {
      P(13, 8, 2, 3, '#123757'); P(12, 6, 3, 2, '#123757'); P(14, 4, 1, 2, '#123757'); P(13, 4, 1, 3, '#4fa7e0');
      P(8, 0, 2, 4, '#8fd4ff'); P(6, 1, 2, 1, '#c9efff'); P(10, 1, 2, 1, '#c9efff'); P(7, 0, 1, 1, '#fff'); P(10, 2, 1, 1, '#fff');
      pBlob(P, 8, 10.2, 7, 5.3, '#123757'); pBlob(P, 8, 10.2, 6.1, 4.5, '#3d8fd0');
      P(4, 6, 2, 2, '#9fdcff'); P(2, 9, 1, 2, '#9fdcff');
      pBlob(P, 8, 12.2, 4.2, 2.4, '#d6f1ff');
      P(1, 11, 2, 2, '#2b6fb0'); P(13, 11, 2, 2, '#2b6fb0');
      P(6, 5, 1, 2, '#f6c94e'); P(8, 4, 1, 3, '#f6c94e'); P(10, 5, 1, 2, '#f6c94e'); P(6, 6, 5, 1, '#f6c94e');
      pEye(P, 4, 8); pEye(P, 10, 8);
      P(7, 10, 2, 1, '#123757'); P(2, 10, 2, 1, '#f6a6b4'); P(12, 10, 2, 1, '#f6a6b4');
    },
    fenne(P) {
      P(12, 9, 3, 3, '#c25a2b'); P(13, 5, 2, 3, '#ff9d2e'); P(13, 3, 2, 3, '#ffd45c'); P(14, 6, 1, 1, '#fff2b0');
      P(2, 13, 4, 2, '#4f2417'); P(10, 13, 4, 2, '#4f2417');
      pBlob(P, 8, 10.3, 4.8, 4.2, '#4f2417'); pBlob(P, 8, 10.4, 4.0, 3.5, '#ef8a3c'); pBlob(P, 8, 11.8, 2.6, 2.0, '#fff1c4');
      P(1, 1, 3, 6, '#4f2417'); P(2, 1, 2, 5, '#ef8a3c'); P(2, 2, 1, 3, '#4f2417');
      P(12, 1, 3, 6, '#4f2417'); P(12, 1, 2, 5, '#ef8a3c'); P(13, 2, 1, 3, '#4f2417');
      pBlob(P, 8, 6.5, 5.0, 4.0, '#4f2417'); pBlob(P, 8, 6.6, 4.2, 3.3, '#f39a48');
      pBlob(P, 8, 8.4, 2.4, 1.5, '#fff1c4');
      pEye(P, 4, 6); pEye(P, 10, 6);
      P(8, 8, 1, 1, '#4f2417'); P(7, 9, 2, 1, '#4f2417');
      P(2, 8, 2, 1, '#f6c94e'); P(12, 8, 2, 1, '#f6c94e');
    },
    fenne2(P) {
      P(0, 7, 4, 2, '#8f2a1c'); P(0, 8, 4, 3, '#e85b33'); P(1, 10, 3, 2, '#f6c94e');
      P(12, 7, 4, 2, '#8f2a1c'); P(12, 8, 4, 3, '#e85b33'); P(12, 10, 3, 2, '#f6c94e');
      P(11, 11, 4, 4, '#8f2a1c'); P(12, 9, 3, 4, '#e85b33'); P(13, 9, 2, 2, '#f6c94e'); P(10, 13, 4, 2, '#f6c94e');
      P(4, 1, 3, 4, '#8f2a1c'); P(5, 0, 3, 4, '#f6c94e'); P(8, 0, 2, 3, '#e85b33'); P(10, 2, 2, 3, '#f6c94e'); P(6, 1, 1, 3, '#ff8a3d');
      P(3, 13, 3, 2, '#4f1c15'); P(10, 13, 3, 2, '#4f1c15');
      pBlob(P, 8, 10.2, 4.8, 4.4, '#4f1c15'); pBlob(P, 8, 10.3, 4.0, 3.7, '#e85b33'); pBlob(P, 8, 11.7, 2.7, 2.2, '#ffe39a');
      pBlob(P, 8, 6.6, 4.8, 4.0, '#4f1c15'); pBlob(P, 8, 6.7, 4.0, 3.3, '#f6c94e');
      P(7, 8, 3, 2, '#fff1c4'); P(8, 9, 1, 2, '#e8962e');
      pEye(P, 4, 6); pEye(P, 10, 6);
      P(2, 7, 2, 2, '#e85b33'); P(12, 7, 2, 2, '#e85b33');
    },
    fin(P) {
      P(7, 1, 2, 4, '#123757'); P(6, 2, 4, 3, '#f6c94e'); P(7, 0, 2, 2, '#f6c94e'); P(8, 2, 1, 2, '#ff8a3d');
      P(0, 8, 3, 4, '#123757'); P(1, 8, 2, 3, '#5bc0de'); P(13, 8, 3, 4, '#123757'); P(13, 8, 2, 3, '#5bc0de');
      pBlob(P, 8, 9.6, 5.4, 5.0, '#123757'); pBlob(P, 8, 9.6, 4.6, 4.2, '#45a8cf');
      pBlob(P, 8, 11.6, 3.4, 2.4, '#ffe08a');
      pEye(P, 4, 8); pEye(P, 10, 8);
      P(7, 11, 2, 1, '#123757'); P(2, 10, 2, 1, '#ffb3c4'); P(12, 10, 2, 1, '#ffb3c4');
      P(6, 5, 1, 1, '#9be4f5'); P(9, 6, 1, 1, '#9be4f5'); P(8, 4, 1, 1, '#9be4f5');
    },
    fin2(P) {
      P(5, 0, 2, 4, '#f6c94e'); P(8, 0, 2, 3, '#f6c94e'); P(4, 1, 2, 3, '#d9a32e'); P(10, 1, 2, 3, '#d9a32e'); P(7, 0, 1, 2, '#fff1a8');
      P(0, 7, 3, 4, '#a66f1c'); P(0, 8, 2, 3, '#f6c94e'); P(13, 7, 3, 4, '#a66f1c'); P(14, 8, 2, 3, '#f6c94e');
      pBlob(P, 8, 9.8, 7, 5.8, '#0c2742'); pBlob(P, 8, 9.8, 6.1, 5.0, '#2d7cb8');
      P(4, 6, 2, 1, '#66c2e8'); P(9, 5, 2, 1, '#66c2e8'); P(11, 8, 1, 1, '#66c2e8'); P(5, 9, 1, 1, '#66c2e8');
      pBlob(P, 8, 12, 4.4, 2.2, '#fff1c4');
      P(5, 12, 1, 2, '#fff'); P(7, 12, 1, 1, '#fff'); P(9, 12, 1, 2, '#fff'); P(11, 12, 1, 1, '#fff');
      P(3, 7, 4, 1, '#0c2742'); P(10, 7, 4, 1, '#0c2742');
      P(4, 8, 2, 2, '#fff'); P(5, 8, 1, 1, '#17243b'); P(11, 8, 2, 2, '#fff'); P(11, 8, 1, 1, '#17243b');
    }
  };
  for (const id of Object.keys(defs)) {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const P = (x, y, w, h, col) => {
      x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
      if (w <= 0 || h <= 0) return;
      g.fillStyle = col; g.fillRect(x, y, w, h);
    };
    defs[id](P);
    SPRITES[id] = c;
  }
}
function drawSprite(g, spriteId, cx, cy, scale, flip, alpha) {
  const img = SPRITES[spriteId];
  if (!img) return;
  const size = 16 * scale;
  g.save();
  if (alpha !== undefined) g.globalAlpha = alpha;
  g.imageSmoothingEnabled = false;
  g.translate(Math.round(cx), Math.round(cy));
  if (flip) g.scale(-1, 1);
  g.drawImage(img, -Math.round(size / 2), -Math.round(size / 2), size, size);
  g.restore();
}
function paintMini(canvas, spriteId, bg) {
  const g = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  const s = Math.max(1, Math.floor(Math.min(w, h) / 16));
  const size = 16 * s;
  g.drawImage(SPRITES[spriteId], Math.round((w - size) / 2), Math.round((h - size) / 2), size, size);
}

/* ============================================================
   MUNDO: mapa de 72x48 tiles (32 px)
   ============================================================ */
const GUARDIAN_IDS = ['cave', 'forest', 'lake'];
const GUARDIAN_DEFS = {
  cave: { id: 'cave', name: 'Terrano', full: 'Guardián Terrano', place: 'Caverna Ámbar', x: tc(15, 8).x, y: tc(15, 8).y,
    creature: 'fenne', lvl: 6, rewardCoins: 35, rewardXp: 100, look: 'gFire',
    intro: 'La roca y el fuego ponen a prueba a los valientes.',
    thanks: 'La caverna vuelve a estar en calma. Tu valor es digno del valle.' },
  forest: { id: 'forest', name: 'Silvana', full: 'Guardián Silvana', place: 'Bosque Susurro', x: tc(63, 8).x, y: tc(63, 8).y,
    creature: 'moss2', lvl: 8, rewardCoins: 50, rewardXp: 130, look: 'gPlant',
    intro: 'El bosque escucha cada paso. ¿Tu corazón también?',
    thanks: 'Las hojas te sonríen. Cuida del bosque, viajero.' },
  lake: { id: 'lake', name: 'Marina', full: 'Guardián Marina', place: 'Lago Espejo', x: 1952, y: 1196,
    creature: 'fin2', lvl: 10, rewardCoins: 70, rewardXp: 160, look: 'gWater',
    intro: 'Las olas solo obedecen a quien persevera.',
    thanks: 'El lago vuelve a estar en calma. Gracias por devolvernos la paz.' }
};
const PICKUP_DEFS = [
  { id: 'p_seed_meadow', item: 'seed', qty: 2, tx: 12, ty: 36 },
  { id: 'p_potion_meadow', item: 'potion', qty: 2, tx: 15, ty: 41 },
  { id: 'p_berry_meadow', item: 'berry', qty: 2, tx: 10, ty: 39 },
  { id: 'p_seed_forest', item: 'seed', qty: 2, tx: 66, ty: 12 },
  { id: 'p_berry_forest', item: 'berry', qty: 2, tx: 55, ty: 9 },
  { id: 'p_coin_cave', item: 'coin', qty: 12, tx: 6, ty: 11 },
  { id: 'p_potion_lake', item: 'potion', qty: 1, tx: 66, ty: 33 }
];
const ITEM_INFO = {
  seed: { name: 'Semilla mágica', glyph: '🌱', desc: 'Se lanza en combate para capturar criaturas salvajes.' },
  potion: { name: 'Poción', glyph: '🧪', desc: 'Restaura 30 PS a la criatura líder.' },
  berry: { name: 'Baya dulce', glyph: '🍓', desc: 'Restaura 15 PS a la criatura líder.' },
  coin: { name: 'Monedas', glyph: '🪙', desc: 'Sirven para comprar en la tienda de Tomo.' }
};
const SHOP = [
  { item: 'seed', price: 5 },
  { item: 'potion', price: 4 },
  { item: 'berry', price: 2 }
];
const LOOKS = {
  player: { outline: '#17243b', skin: '#f0b385', hair: '#6b3e28', hat: '#e1b13f', hatLight: '#f7d86a', body: '#2f7f92', accent: '#f6c94e', pants: '#27384f', boots: '#5b3a25' },
  healer: { outline: '#20323b', skin: '#f2c19d', hair: '#e8e2d0', hat: '#f7f1dd', hatLight: '#cfc3a6', body: '#e9e1cd', accent: '#78b86a', pants: '#b9ad95', boots: '#7c6a54' },
  merchant: { outline: '#2a2118', skin: '#e8b184', hair: '#6d4426', hat: '#8a5a2e', hatLight: '#d79f2e', body: '#3f8a5b', accent: '#f6c94e', pants: '#4f3a2a', boots: '#382719' },
  elder: { outline: '#2a2433', skin: '#eac09c', hair: '#ddd7cb', hat: '#8c83c4', hatLight: '#b8b0e6', body: '#8c83c4', accent: '#f6c94e', pants: '#514a6e', boots: '#342f48' },
  gFire: { outline: '#2b1916', skin: '#d9a074', hair: '#c67f2e', hat: '#7f362c', hatLight: '#f0a13a', body: '#a54a2f', accent: '#f6c94e', pants: '#4a2a22', boots: '#2f1c18', staff: '#f0a13a' },
  gPlant: { outline: '#14281f', skin: '#e0b28a', hair: '#5c4528', hat: '#2f6b3e', hatLight: '#7bc86c', body: '#3b8f52', accent: '#f6d65a', pants: '#2c4a35', boots: '#1e3124', staff: '#f6d65a' },
  gWater: { outline: '#10233b', skin: '#e5b491', hair: '#d5dff0', hat: '#2a5f9e', hatLight: '#7cc7e8', body: '#3b7fc0', accent: '#bfe9ff', pants: '#223d63', boots: '#14273f', staff: '#7cc7e8' }
};
const HOUSES = [
  { tx: 29, ty: 20, w: 5, h: 4, roof: '#b5503c', roofDark: '#85342c', roofLight: '#d26b50', wall: '#ecd2a2', wallShade: '#d4b37e', door: '#6b412d', trim: '#7d5138', awning: false },
  { tx: 36, ty: 20, w: 5, h: 4, roof: '#4f7f98', roofDark: '#355d76', roofLight: '#6ea3bd', wall: '#ead5aa', wallShade: '#cfb588', door: '#5c3a2a', trim: '#6f573c', awning: false },
  { tx: 43, ty: 20, w: 4, h: 4, roof: '#3f8a5c', roofDark: '#2b6644', roofLight: '#61b07c', wall: '#f0d9a8', wallShade: '#d7bd88', door: '#5c3a2a', trim: '#6a5038', awning: true }
];

let tiles = [], solid = [], grassSet = new Set(), worldObjects = [], interactables = [], blockers = [];
let guardianObjs = {}, pickupObjs = {};
let mapTime = 0;

function inGrid(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }
function setTile(x, y, t, isSolid) {
  if (!inGrid(x, y)) return;
  tiles[y][x] = t;
  solid[y][x] = !!isSolid;
}
function getTile(x, y) { return inGrid(x, y) ? tiles[y][x] : 'edge'; }
function cellKey(x, y) { return x + ',' + y; }
function addGrassRect(x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!inGrid(x, y) || solid[y][x]) continue;
    if (['grass', 'forest', 'cave', 'sand'].includes(tiles[y][x])) grassSet.add(cellKey(x, y));
  }
}
function buildWorld() {
  tiles = Array.from({ length: ROWS }, () => Array(COLS).fill('grass'));
  solid = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  grassSet = new Set(); worldObjects = []; interactables = []; blockers = [];
  guardianObjs = {}; pickupObjs = {};

  // borde decorativo (bosque impenetrable)
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (x < 3 || y < 3 || x >= COLS - 3 || y >= ROWS - 3) setTile(x, y, 'edge', true);
  }

  // ---- CAVERNA ÁMBAR (noroeste) ----
  for (let y = 5; y <= 16; y++) for (let x = 5; x <= 19; x++) setTile(x, y, 'cave', false);
  for (let y = 4; y <= 17; y++) for (let x = 4; x <= 20; x++) {
    if (x === 4 || x === 20 || y === 4 || y === 17) setTile(x, y, 'wall', true);
  }
  for (const [x, y] of [[10, 16], [11, 16], [10, 17], [11, 17]]) setTile(x, y, 'cave', false);
  for (const [x, y] of [[7, 7], [8, 7], [15, 6], [16, 6], [13, 9], [14, 9], [6, 13], [7, 13]]) setTile(x, y, 'rock', true);
  for (let y = 18; y <= 27; y++) for (let x = 10; x <= 11; x++) setTile(x, y, 'path', false);
  addGrassRect(6, 10, 8, 12);
  addGrassRect(12, 14, 15, 15);
  addGrassRect(17, 11, 18, 14);
  addGrassRect(5, 5, 6, 8);

  // ---- BOSQUE SUSURRO (noreste) ----
  for (let y = 5; y <= 23; y++) for (let x = 52; x <= 67; x++) setTile(x, y, 'forest', false);
  for (let y = 4; y <= 24; y++) for (let x = 51; x <= 68; x++) {
    if (x === 51 || x === 68 || y === 4 || y === 24) setTile(x, y, 'tree', true);
  }
  for (const [x, y] of [[55, 20], [56, 20], [62, 21], [63, 21], [65, 19], [66, 19], [54, 16], [55, 16], [57, 13],
    [63, 14], [64, 14], [66, 13], [65, 11], [53, 9], [54, 9], [56, 7], [57, 7], [66, 7]]) {
    setTile(x, y, 'tree', true);
  }
  for (const [x, y] of [[59, 24], [60, 24]]) setTile(x, y, 'forest', false);
  for (let y = 25; y <= 27; y++) for (let x = 59; x <= 60; x++) setTile(x, y, 'path', false);
  addGrassRect(54, 11, 66, 22);

  // ---- LAGO ESPEJO (sureste) ----
  for (let y = 33; y <= 44; y++) for (let x = 49; x <= 68; x++) setTile(x, y, 'sand', false);
  for (let y = 36; y <= 42; y++) for (let x = 54; x <= 65; x++) setTile(x, y, 'water', true);
  for (let y = 36; y <= 38; y++) for (let x = 60; x <= 61; x++) setTile(x, y, 'dock', false);
  for (let y = 30; y <= 34; y++) for (let x = 60; x <= 61; x++) setTile(x, y, 'path', false);
  addGrassRect(50, 36, 53, 42);
  addGrassRect(66, 35, 67, 41);
  addGrassRect(55, 34, 58, 34);

  // ---- PRADERA DE LAS FLORES (suroeste) ----
  for (let y = 38; y <= 40; y++) for (let x = 17; x <= 20; x++) setTile(x, y, 'water', true);
  for (const [x, y] of [[7, 34], [21, 35], [21, 42], [8, 43], [23, 38], [5, 36]]) setTile(x, y, 'tree', true);
  addGrassRect(8, 35, 20, 42);

  // ---- ALDEA LUMEN (centro) ----
  for (let y = 19; y <= 31; y++) for (let x = 27; x <= 46; x++) setTile(x, y, 'town', false);
  for (let x = 3; x <= 68; x++) { setTile(x, 28, 'path', false); setTile(x, 29, 'path', false); }
  for (let y = 3; y <= 44; y++) for (let x = 41; x <= 42; x++) setTile(x, y, 'path', false);
  for (const h of HOUSES) {
    for (let y = h.ty; y < h.ty + h.h; y++) for (let x = h.tx; x < h.tx + h.w; x++) setTile(x, y, 'town', true);
  }
  for (const [x, y] of [[34, 26], [35, 26], [34, 27], [35, 27]]) setTile(x, y, 'fountain', true);

  // ---- objetos del mundo ----
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (tiles[y][x] === 'tree') worldObjects.push({ kind: 'tree', tx: x, ty: y, sortY: (y + 1) * T });
  }
  for (const h of HOUSES) {
    worldObjects.push({ kind: 'house', h, x: h.tx * T, y: h.ty * T, w: h.w * T, hh: h.h * T, sortY: (h.ty + h.h) * T });
  }
  for (const id of GUARDIAN_IDS) {
    const g = GUARDIAN_DEFS[id];
    const obj = { kind: 'guardian', id, x: g.x, y: g.y, r: 50, label: `Desafiar a ${g.full}`, def: g };
    guardianObjs[id] = obj;
    interactables.push(obj);
    blockers.push({ x: g.x, y: g.y, r: 9 });
  }
  // Aldeanos
  const npcDefs = [
    { kind: 'healer', id: 'healer', name: 'Lía', role: 'Curandera', npc: 'Lía', x: tc(33, 27).x, y: tc(33, 27).y, r: 50, label: 'Hablar con Lía (curandera)', look: LOOKS.healer, marker: 'heal',
      talk: () => { healTeam(); showToast('Lía cuida de tu equipo: ¡todos recuperan sus PS!'); updateHud(); } },
    { kind: 'shop', id: 'shop', name: 'Tomo', role: 'Mercader', npc: 'Tomo', x: tc(45, 24).x, y: tc(45, 24).y, r: 52, label: 'Hablar con Tomo (mercader)', look: LOOKS.merchant, marker: 'coin',
      talk: () => openModal('shop') },
    { kind: 'elder', id: 'elder', name: 'Alba', role: 'Aldeana', npc: 'Alba', x: tc(40, 29).x, y: tc(40, 29).y, r: 48, label: 'Hablar con Alba (aldeana)', look: LOOKS.elder, marker: 'talk',
      talk: () => showToast('Alba: «Los guardianes dominan Fuego, Planta y Agua. ¡Lleva un equipo variado!»', 4200) }
  ];
  for (const n of npcDefs) {
    interactables.push(n);
    blockers.push({ x: n.x, y: n.y, r: 9 });
  }
  // Carteles
  const signDefs = [
    { id: 'sign_village', x: tc(39, 27).x, y: tc(39, 27).y, label: 'Leer el cartel de la aldea',
      text: 'ALDEA LUMEN · Lía cura gratis junto a la fuente. Tomo vende semillas y pociones.' },
    { id: 'sign_forest', x: tc(58, 27).x, y: tc(58, 27).y, label: 'Leer el cartel del bosque',
      text: 'BOSQUE SUSURRO · Hay criaturas entre la hierba alta. Al norte espera la Guardiana Silvana (Planta).' },
    { id: 'sign_cave', x: tc(9, 26).x, y: tc(9, 26).y, label: 'Leer el cartel de la caverna',
      text: 'CAVERNA ÁMBAR · El Guardián Terrano (Fuego) vigila la sala del fondo.' },
    { id: 'sign_lake', x: tc(58, 31).x, y: tc(58, 31).y, label: 'Leer el cartel del lago',
      text: 'LAGO ESPEJO · La Guardiana Marina (Agua) aguarda al final del muelle.' },
    { id: 'sign_meadow', x: tc(6, 31).x, y: tc(6, 31).y, label: 'Leer el cartel de la pradera',
      text: 'PRADERA DE LAS FLORES · Buen lugar para entrenar y buscar semillas.' }
  ];
  for (const s of signDefs) {
    const obj = { kind: 'sign', id: s.id, x: s.x, y: s.y, r: 44, label: s.label, text: s.text };
    interactables.push(obj);
    blockers.push({ x: s.x, y: s.y, r: 6 });
  }
  // Objetos recogibles
  for (const d of PICKUP_DEFS) {
    const pos = tc(d.tx, d.ty);
    const obj = { kind: 'pickup', id: d.id, item: d.item, qty: d.qty, x: pos.x, y: pos.y, r: 42,
      label: 'Recoger ' + ITEM_INFO[d.item].name.toLowerCase() + ' (+' + d.qty + ')' };
    pickupObjs[d.id] = obj;
    interactables.push(obj);
  }
}
function locationAt(x, y) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  if (tx >= 26 && tx <= 47 && ty >= 18 && ty <= 31) return 'Aldea Lumen';
  if (tx >= 4 && tx <= 20 && ty >= 4 && ty <= 17) return 'Caverna Ámbar';
  if (tx >= 51 && tx <= 68 && ty >= 4 && ty <= 24) return 'Bosque Susurro';
  if (tx >= 49 && tx <= 68 && ty >= 32) return 'Lago Espejo';
  if (tx <= 25 && ty >= 32) return 'Pradera de las Flores';
  return 'Valle Etheria';
}
function zoneAt(x, y) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  if (tx >= 4 && tx <= 20 && ty >= 4 && ty <= 17) return 'cave';
  if (tx >= 51 && tx <= 68 && ty >= 4 && ty <= 24) return 'forest';
  if (tx >= 49 && tx <= 68 && ty >= 32) return 'lake';
  return 'meadow';
}
function blockedAt(px, py) {
  const tx = Math.floor(px / T), ty = Math.floor(py / T);
  if (!inGrid(tx, ty)) return true;
  if (solid[ty][tx]) return true;
  for (const b of blockers) {
    const dx = px - b.x, dy = py - b.y, rr = b.r + 5;
    if (dx * dx + dy * dy < rr * rr) return true;
  }
  return false;
}
function canStand(x, y) {
  return !blockedAt(x - 5, y - 3) && !blockedAt(x + 5, y - 3) && !blockedAt(x - 5, y + 5) && !blockedAt(x + 5, y + 5) && !blockedAt(x, y + 6) && !blockedAt(x, y - 2);
}
function isInTallGrass(x, y) {
  return grassSet.has(cellKey(Math.floor(x / T), Math.floor(y / T)));
}

/* ============================================================
   DIBUJO DEL MUNDO
   ============================================================ */
function townBase(g, tx, ty, x, y) {
  g.fillStyle = (tx + ty) % 2 ? '#d3b47d' : '#d9bd89';
  g.fillRect(x, y, T, T);
  g.fillStyle = 'rgba(105,76,42,.22)';
  g.fillRect(x, y + 15, T, 1);
  g.fillRect(x + ((ty % 2) ? 8 : 24), y, 1, 15);
  g.fillRect(x + ((ty % 2) ? 24 : 8), y + 16, 1, 16);
  // Plaza empedrada alrededor de la fuente
  if (tx >= 32 && tx <= 39 && ty >= 25 && ty <= 30) {
    g.fillStyle = (tx + ty) % 2 ? '#e2cda0' : '#ceb58a';
    g.fillRect(x, y, T, T);
    g.fillStyle = 'rgba(94,72,44,.2)';
    g.fillRect(x, y, T, 1); g.fillRect(x, y, 1, T);
    if (tx === 32 || ty === 25) { g.fillStyle = '#b89c6c'; g.fillRect(x, y, T, 2); g.fillRect(x, y, 2, T); }
  }
}
function drawTallGrass(g, x, y, h, variant, time) {
  const pal = variant === 'cave' ? ['#2c5a50', '#5f9e88', '#93d2b2']
    : variant === 'sand' ? ['#7e8a45', '#b4ab55', '#ded07a']
    : variant === 'forest' ? ['#2f6e3c', '#5aa451', '#93d174']
    : ['#3f8240', '#6cb257', '#a6dc7c'];
  const sway = Math.round(Math.sin(time * 2 + (x + y) * 0.045));
  for (let i = 0; i < 5; i++) {
    const bx = x + 2 + i * 6 + (h % 3);
    const bh = 9 + ((h >> (i + 1)) % 8);
    g.fillStyle = pal[0]; g.fillRect(bx, y + T - bh, 4, bh);
    g.fillStyle = pal[1]; g.fillRect(bx + 1 + (i % 2 ? sway : -sway), y + T - bh + 2, 3, bh - 2);
    g.fillStyle = pal[2]; g.fillRect(bx + 1, y + T - bh, 2, 3);
  }
}
function drawGroundTile(g, tx, ty, time) {
  const t = getTile(tx, ty), x = tx * T, y = ty * T, h = hash2(tx, ty);
  switch (t) {
    case 'grass': {
      g.fillStyle = ((tx + ty) & 1) ? '#7dbd5e' : '#78b659'; g.fillRect(x, y, T, T);
      if (h % 4 === 0) { g.fillStyle = '#70ad52'; g.fillRect(x + (h % 18), y + 4 + ((h >> 3) % 20), 9, 4); }
      g.fillStyle = '#5f9c4b';
      const ox = h % 16 + 4, oy = (h >> 4) % 16 + 9;
      g.fillRect(x + ox, y + oy, 2, 4); g.fillRect(x + ox + 4, y + oy + 2, 2, 3);
      if (h % 9 === 0) {
        const fx = x + 5 + (h % 14), fy = y + 6 + ((h >> 5) % 14);
        g.fillStyle = ['#fff1c4', '#ffd0d8', '#ffe36e', '#d9c7ff'][(h >> 2) % 4]; g.fillRect(fx, fy, 4, 4);
        g.fillStyle = '#f6c94e'; g.fillRect(fx + 1, fy + 1, 2, 2);
        g.fillStyle = '#4f9147'; g.fillRect(fx + 1, fy + 4, 1, 3);
      }
      break;
    }
    case 'town': townBase(g, tx, ty, x, y); break;
    case 'path': {
      g.fillStyle = ((tx + ty) & 1) ? '#d8bd86' : '#d2b67f'; g.fillRect(x, y, T, T);
      g.fillStyle = 'rgba(120,88,48,.25)';
      g.fillRect(x + (h % 22) + 4, y + ((h >> 3) % 24) + 4, 4, 2);
      g.fillRect(x + ((h >> 5) % 22) + 4, y + ((h >> 9) % 24) + 4, 2, 2);
      g.fillStyle = 'rgba(255,240,200,.22)'; g.fillRect(x + 2, y + 2, 5, 1);
      break;
    }
    case 'forest': case 'tree': {
      g.fillStyle = ((tx + ty) & 1) ? '#3f7043' : '#3b6a3f'; g.fillRect(x, y, T, T);
      g.fillStyle = '#325d38';
      g.fillRect(x + 4 + (h % 18), y + 6 + ((h >> 4) % 16), 5, 3);
      g.fillStyle = '#4b8249'; g.fillRect(x + 8 + ((h >> 6) % 14), y + 16 + ((h >> 2) % 10), 2, 4);
      if (h % 7 === 0) { g.fillStyle = '#d7b35e'; g.fillRect(x + 12 + (h % 8), y + 8 + (h % 10), 3, 3); }
      break;
    }
    case 'cave': case 'rock': {
      g.fillStyle = ((tx + ty) & 1) ? '#4b4852' : '#47444e'; g.fillRect(x, y, T, T);
      g.fillStyle = '#3c3943'; g.fillRect(x + (h % 20) + 2, y + ((h >> 4) % 22) + 4, 8, 2);
      g.fillStyle = '#58545f'; g.fillRect(x + ((h >> 8) % 22) + 4, y + ((h >> 2) % 22) + 5, 3, 2);
      if (h % 11 === 0) { g.fillStyle = '#6fd3d4'; g.fillRect(x + 6, y + 22, 3, 5); g.fillRect(x + 8, y + 24, 2, 3); g.fillStyle = '#c8f4ee'; g.fillRect(x + 6, y + 22, 1, 2); }
      break;
    }
    case 'sand': {
      g.fillStyle = ((tx + ty) & 1) ? '#dfcb96' : '#dac58e'; g.fillRect(x, y, T, T);
      g.fillStyle = '#c9b27a'; g.fillRect(x + (h % 20) + 4, y + ((h >> 4) % 20) + 6, 5, 2);
      g.fillStyle = '#f1e3b8'; g.fillRect(x + ((h >> 7) % 22) + 4, y + ((h >> 2) % 22) + 6, 2, 2);
      break;
    }
    case 'water': {
      g.fillStyle = '#3c88ab'; g.fillRect(x, y, T, T);
      g.fillStyle = '#32789b'; g.fillRect(x, y + ((ty & 1) ? 22 : 9), T, 3);
      const wave = (Math.floor(time * 10) + h) % (T - 6);
      g.fillStyle = '#8fd4e6'; g.fillRect(x + wave, y + 8 + (h % 3) * 8, 9, 2);
      g.fillStyle = '#bfe9f0'; g.fillRect(x + ((h % 16) + 4), y + 22 - (h % 2) * 10, 4, 2);
      // espuma junto a la orilla
      if (getTile(tx, ty - 1) !== 'water' && getTile(tx, ty - 1) !== 'dock') { g.fillStyle = '#d6f1f2'; g.fillRect(x, y, T, 3); }
      if (getTile(tx, ty + 1) !== 'water' && getTile(tx, ty + 1) !== 'dock') { g.fillStyle = '#d6f1f2'; g.fillRect(x, y + T - 3, T, 3); }
      if (getTile(tx - 1, ty) !== 'water' && getTile(tx - 1, ty) !== 'dock') { g.fillStyle = '#d6f1f2'; g.fillRect(x, y, 3, T); }
      if (getTile(tx + 1, ty) !== 'water' && getTile(tx + 1, ty) !== 'dock') { g.fillStyle = '#d6f1f2'; g.fillRect(x + T - 3, y, 3, T); }
      break;
    }
    case 'dock': {
      g.fillStyle = '#3c88ab'; g.fillRect(x, y, T, T);
      g.fillStyle = '#7c5637'; g.fillRect(x, y, T, T);
      g.fillStyle = '#ba8759'; g.fillRect(x + 2, y, T - 4, T);
      g.fillStyle = '#986b43';
      g.fillRect(x + 2, y + 7, T - 4, 2); g.fillRect(x + 2, y + 17, T - 4, 2); g.fillRect(x + 2, y + 26, T - 4, 2);
      g.fillStyle = '#d29c69'; g.fillRect(x + 5, y + 2, 8, 2); g.fillRect(x + 18, y + 12, 7, 2); g.fillRect(x + 7, y + 21, 9, 2);
      // postes
      g.fillStyle = '#5d3f28'; g.fillRect(x + 2, y + T - 7, 5, 7); g.fillRect(x + T - 7, y + T - 7, 5, 7);
      g.fillStyle = '#a57547'; g.fillRect(x + 3, y + T - 6, 3, 2); g.fillRect(x + T - 6, y + T - 6, 3, 2);
      break;
    }
    case 'fountain': {
      townBase(g, tx, ty, x, y);
      g.fillStyle = '#b8a988'; g.fillRect(x, y, T, T);
      g.fillStyle = '#d6cab0'; g.fillRect(x + 2, y + 2, T - 4, T - 4);
      const leftCol = tx === 34, topRow = ty === 26;
      const ix = x + (leftCol ? 6 : 0), iy = y + (topRow ? 6 : 0);
      const iw = leftCol ? T - 6 : T - 26, ih = topRow ? T - 6 : T - 26;
      g.fillStyle = '#8e8168'; g.fillRect(ix, iy, iw, ih);
      g.fillStyle = '#4e9fc2'; g.fillRect(ix + 2, iy + 2, iw - 4, ih - 4);
      const wav = (Math.floor(time * 6) + tx + ty) % 12;
      g.fillStyle = '#9adbe8'; g.fillRect(ix + 4 + wav, iy + 5, 5, 2); g.fillRect(ix + 10 - (wav % 5), iy + 13, 4, 2);
      if (tx === 35 && ty === 27) {
        const cx = 34 * T + T, cy = 26 * T + T; // centro de la fuente (64x64)
        g.fillStyle = '#8e8168'; g.fillRect(cx - 8, cy - 8, 16, 16);
        g.fillStyle = '#d6cab0'; g.fillRect(cx - 6, cy - 6, 12, 12);
        g.fillStyle = '#bfe9f0'; g.fillRect(cx - 3, cy - 10, 6, 14);
        g.fillStyle = '#e9fbfb'; g.fillRect(cx - 1, cy - 18 + Math.round(Math.sin(time * 4) * 2), 3, 9);
        g.fillStyle = '#9adbe8'; g.fillRect(cx - 12, cy + 4, 4, 3); g.fillRect(cx + 8, cy + 4, 4, 3);
      }
      break;
    }
    case 'wall': {
      g.fillStyle = '#4c4754'; g.fillRect(x, y, T, T);
      const off = (ty & 1) ? 8 : 0;
      g.fillStyle = '#686271'; g.fillRect(x + 2, y + 2, 13, 12); g.fillRect(x + 17, y + 2, 13, 12);
      g.fillRect(x + 2 + off, y + 18, 13, 12); g.fillRect(x + 18 + off - 16, y + 18, 12, 12);
      g.fillStyle = '#7f7889'; g.fillRect(x + 4, y + 4, 8, 3); g.fillRect(x + 20, y + 20, 7, 2);
      g.fillStyle = '#383440'; g.fillRect(x, y + 15, T, 2); g.fillRect(x + 15, y, 2, 15); g.fillRect(x, y + 30, T, 2);
      break;
    }
    case 'rock': {
      g.fillStyle = '#45424c'; g.fillRect(x, y, T, T);
      g.fillStyle = '#2c2a33'; g.fillRect(x + 5, y + 13, 24, 16); g.fillRect(x + 9, y + 8, 16, 24);
      g.fillStyle = '#6e6878'; g.fillRect(x + 8, y + 10, 18, 16); g.fillRect(x + 10, y + 8, 12, 20);
      g.fillStyle = '#8c8597'; g.fillRect(x + 10, y + 11, 8, 4); g.fillRect(x + 20, y + 15, 4, 5);
      g.fillStyle = '#504b59'; g.fillRect(x + 14, y + 18, 6, 7);
      break;
    }
    case 'edge': default: {
      g.fillStyle = '#183426'; g.fillRect(x, y, T, T);
      g.fillStyle = (h & 1) ? '#1e4532' : '#1c3f2e';
      g.fillRect(x + 1, y + 2, 30, 28);
      g.fillStyle = (h & 2) ? '#245239' : '#215038';
      g.fillRect(x + 6, y + 8, 20, 16); g.fillRect(x + 11, y + 4, 10, 24);
      break;
    }
  }
  if (grassSet.has(cellKey(tx, ty))) {
    const variant = t === 'cave' ? 'cave' : t === 'sand' ? 'sand' : t === 'forest' ? 'forest' : 'grass';
    drawTallGrass(g, x, y, hash2(tx + 7, ty + 3), variant, time);
  }
}

function drawTree(g, tx, ty, h) {
  const x = tx * T + 16, y = ty * T + 31;
  g.fillStyle = 'rgba(8,22,15,.25)'; g.fillRect(x - 13, y - 3, 26, 6); g.fillRect(x - 9, y - 6, 18, 3);
  g.fillStyle = '#4b2f1f'; g.fillRect(x - 4, y - 15, 8, 15);
  g.fillStyle = '#73482c'; g.fillRect(x - 4, y - 15, 3, 15);
  const cDark = h % 3 === 0 ? '#153d29' : '#19472e';
  const cMain = h % 3 === 0 ? '#2b7440' : '#327f45';
  const cLight = h % 3 === 0 ? '#4f9f5a' : '#57ab5f';
  g.fillStyle = cDark;
  g.fillRect(x - 18, y - 25, 36, 12); g.fillRect(x - 14, y - 35, 28, 12); g.fillRect(x - 9, y - 44, 18, 11); g.fillRect(x - 4, y - 51, 8, 9);
  g.fillStyle = cMain;
  g.fillRect(x - 15, y - 28, 30, 9); g.fillRect(x - 11, y - 37, 22, 10); g.fillRect(x - 6, y - 45, 12, 9);
  g.fillStyle = cLight;
  g.fillRect(x - 11, y - 31, 9, 4); g.fillRect(x - 7, y - 40, 8, 4); g.fillRect(x - 2, y - 47, 4, 3); g.fillRect(x - 14, y - 23, 6, 2);
}
function drawHouse(g, o) {
  const h = o.h, x = o.x, y = o.y, W = o.w, H = o.hh;
  const roofH = Math.round(H * 0.44), wallTop = y + roofH;
  g.fillStyle = 'rgba(10,18,14,.24)'; g.fillRect(x + 6, y + H - 5, W - 2, 9);
  // paredes
  g.fillStyle = h.wallShade; g.fillRect(x + 4, wallTop, W - 8, H - roofH - 4);
  g.fillStyle = h.wall; g.fillRect(x + 8, wallTop + 4, W - 16, H - roofH - 14);
  g.fillStyle = h.trim;
  g.fillRect(x + 4, wallTop, 4, H - roofH - 4); g.fillRect(x + W - 8, wallTop, 4, H - roofH - 4);
  g.fillRect(x + 4, wallTop, W - 8, 4); g.fillRect(x + 4, y + H - 8, W - 8, 4);
  g.fillStyle = h.wallShade; g.fillRect(x + 8, y + H - 18, W - 16, 4);
  // tejado
  g.fillStyle = h.roofDark; g.fillRect(x, y + 16, W, roofH - 14);
  g.fillStyle = h.roof; g.fillRect(x + 4, y + 8, W - 8, roofH - 14);
  g.fillStyle = h.roofLight;
  for (let yy = y + 14; yy < wallTop - 8; yy += 10) {
    for (let xx = x + 8 + ((yy / 10) & 1 ? 6 : 0); xx < x + W - 14; xx += 22) g.fillRect(xx, yy, 11, 3);
  }
  g.fillStyle = h.roofDark; g.fillRect(x + 10, y + 4, W - 20, 5); g.fillRect(x + W / 2 - 14, y, 28, 6);
  // chimenea
  const chx = x + W - 34;
  g.fillStyle = '#6e5a55'; g.fillRect(chx, y - 4, 14, 22); g.fillStyle = '#937a72'; g.fillRect(chx + 2, y - 4, 5, 18); g.fillStyle = '#4f403d'; g.fillRect(chx - 2, y - 8, 18, 5);
  // ventanas
  if (!h.awning) {
    const wy = wallTop + 12;
    for (const wx of [x + 22, x + W - 48]) {
      g.fillStyle = h.trim; g.fillRect(wx - 3, wy - 3, 32, 26);
      g.fillStyle = '#bfe4ea'; g.fillRect(wx, wy, 26, 20);
      g.fillStyle = '#8fcbd8'; g.fillRect(wx, wy + 12, 26, 3);
      g.fillStyle = h.trim; g.fillRect(wx + 12, wy, 2, 20);
      g.fillStyle = '#fff6d0'; g.fillRect(wx + 2, wy + 3, 5, 6);
    }
  } else {
    // escaparate y toldo de tienda
    const wx = x + 14, wy = wallTop + 18;
    g.fillStyle = h.trim; g.fillRect(wx - 3, wy - 3, 44, 30);
    g.fillStyle = '#bfe4ea'; g.fillRect(wx, wy, 38, 24);
    g.fillStyle = '#8fcbd8'; g.fillRect(wx, wy + 14, 38, 3);
    g.fillStyle = '#fff6d0'; g.fillRect(wx + 3, wy + 4, 8, 6);
    g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(wx + 20, wy + 4, 12, 2);
  }
  // puerta
  const dx = x + Math.round(W / 2) - 14 + (h.awning ? 6 : 0), dy = y + H - 36;
  g.fillStyle = h.trim; g.fillRect(dx - 3, dy - 3, 32, 35);
  g.fillStyle = h.door; g.fillRect(dx, dy, 26, 30);
  g.fillStyle = h.roofDark; g.fillRect(dx + 4, dy + 4, 18, 9);
  g.fillStyle = '#f6c94e'; g.fillRect(dx + 19, dy + 17, 3, 3);
  // toldo
  if (h.awning) {
    const ay = wallTop - 4;
    g.fillStyle = h.roofDark; g.fillRect(x + 10, ay, W - 20, 18);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = i % 2 ? '#f8edca' : '#c94b4d';
      g.fillRect(x + 12 + i * 11, ay + 2, 11, 12);
      g.fillRect(x + 12 + i * 11, ay + 14, 11, 3);
    }
    g.fillStyle = '#f6c94e'; g.fillRect(x + W / 2 - 9, ay + 4, 18, 9); g.fillStyle = h.roofDark; g.fillRect(x + W / 2 - 5, ay + 7, 10, 3);
  }
}
function drawSign(g, x, y) {
  const bx = Math.round(x / 2) * 2, by = Math.round(y / 2) * 2;
  g.fillStyle = 'rgba(8,18,14,.22)'; g.fillRect(bx - 8, by + 5, 16, 4);
  g.fillStyle = '#5b3d27'; g.fillRect(bx - 2, by - 8, 4, 16);
  g.fillStyle = '#3f2a1b'; g.fillRect(bx - 12, by - 20, 24, 12);
  g.fillStyle = '#edc56c'; g.fillRect(bx - 10, by - 18, 20, 8);
  g.fillStyle = '#9a7434'; g.fillRect(bx - 7, by - 16, 14, 1); g.fillRect(bx - 7, by - 13, 9, 1);
}

/* ---------- personajes y marcadores ---------- */
let grassMeter = 0, nextEncounter = 130, encounterCooldown = 0;
let walkPhase = 0, playerMoving = false;

function drawPerson(g, x, y, lookKey, dir, step) {
  const L = LOOKS[lookKey] || LOOKS.player;
  const bob = step ? (Math.sin(step * 10) > 0 ? -2 : 0) : 0;
  const bx = Math.round(x / 2) * 2, by = Math.round(y / 2) * 2 + bob;
  g.fillStyle = 'rgba(8,15,20,.26)'; g.fillRect(bx - 11, by - 1, 22, 5); g.fillRect(bx - 7, by + 4, 14, 2);
  const swing = step ? Math.round(Math.sin(step * 10) * 2) : 0;
  // piernas
  g.fillStyle = L.outline; g.fillRect(bx - 7 + swing, by - 11, 6, 11); g.fillRect(bx + 1 - swing, by - 11, 6, 11);
  g.fillStyle = L.pants; g.fillRect(bx - 5 + swing, by - 10, 3, 8); g.fillRect(bx + 2 - swing, by - 10, 3, 8);
  g.fillStyle = L.boots; g.fillRect(bx - 6 + swing, by - 4, 5, 4); g.fillRect(bx + 1 - swing, by - 4, 5, 4);
  // torso
  g.fillStyle = L.outline; g.fillRect(bx - 9, by - 24, 18, 15);
  g.fillStyle = L.body; g.fillRect(bx - 6, by - 22, 12, 11);
  g.fillStyle = L.accent; g.fillRect(bx - 6, by - 13, 12, 3);
  g.fillStyle = L.outline; g.fillRect(bx - 12, by - 22, 4, 10); g.fillRect(bx + 8, by - 22, 4, 10);
  g.fillStyle = L.skin; g.fillRect(bx - 11, by - 13, 3, 3); g.fillRect(bx + 8, by - 13, 3, 3);
  // cabeza
  g.fillStyle = L.outline; g.fillRect(bx - 8, by - 36, 16, 14);
  g.fillStyle = L.skin; g.fillRect(bx - 6, by - 34, 12, 10);
  g.fillStyle = L.hair; g.fillRect(bx - 7, by - 34, 14, 4); g.fillRect(bx - 7, by - 31, 3, 6); g.fillRect(bx + 4, by - 31, 3, 6);
  g.fillStyle = L.outline;
  if (dir === 'down') { g.fillRect(bx - 4, by - 30, 2, 3); g.fillRect(bx + 2, by - 30, 2, 3); }
  else if (dir === 'left') { g.fillRect(bx - 5, by - 30, 2, 3); g.fillStyle = L.hair; g.fillRect(bx + 1, by - 34, 5, 9); }
  else if (dir === 'right') { g.fillRect(bx + 3, by - 30, 2, 3); g.fillStyle = L.hair; g.fillRect(bx - 6, by - 34, 5, 9); }
  else { g.fillStyle = L.hair; g.fillRect(bx - 6, by - 34, 12, 10); }
  // sombrero / capucha
  if (L.hat) {
    g.fillStyle = L.outline; g.fillRect(bx - 12, by - 39, 24, 4);
    g.fillStyle = L.hat; g.fillRect(bx - 7, by - 45, 14, 7);
    g.fillStyle = L.hatLight; g.fillRect(bx - 7, by - 42, 14, 2);
  }
  // bastón de guardián
  if (L.staff) {
    const sx = bx + 13;
    g.fillStyle = '#4a3122'; g.fillRect(sx, by - 42, 3, 42);
    g.fillStyle = L.outline; g.fillRect(sx - 3, by - 49, 9, 9);
    g.fillStyle = L.staff; g.fillRect(sx - 1, by - 47, 5, 5);
    g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(sx - 1, by - 47, 2, 2);
  }
}
function pixDiamond(g, cx, cy, r, color) {
  g.fillStyle = color;
  for (let dy = -r; dy < r; dy += 2) {
    const half = r - Math.abs(dy);
    if (half > 0) g.fillRect(Math.round(cx - half), Math.round(cy + dy), Math.round(half * 2), 2);
  }
}
function drawMarker(g, x, y, type, time, defeated) {
  const bob = Math.round(Math.sin(time * 3 + x * 0.02) * 2);
  const mx = Math.round(x / 2) * 2, my = Math.round(y / 2) * 2 - 70 + bob;
  if (type === 'guardian') {
    if (defeated) {
      g.fillStyle = '#123121'; g.fillRect(mx - 9, my + 2, 18, 16);
      g.fillStyle = '#59c16a'; g.fillRect(mx - 3, my + 8, 4, 8); g.fillRect(mx + 1, my + 4, 4, 5); g.fillRect(mx + 5, my + 2, 4, 4);
    } else {
      pixDiamond(g, mx, my + 8, 10, '#17243b');
      pixDiamond(g, mx, my + 8, 8, '#f6c94e');
      g.fillStyle = '#17243b'; g.fillRect(mx - 1, my + 2, 3, 8); g.fillRect(mx - 1, my + 12, 3, 3);
    }
    return;
  }
  g.fillStyle = '#17243b'; g.fillRect(mx - 10, my, 20, 18); g.fillRect(mx - 8, my - 2, 16, 22);
  g.fillStyle = '#fff8e4'; g.fillRect(mx - 7, my + 2, 14, 12);
  if (type === 'heal') { g.fillStyle = '#3f9f5b'; g.fillRect(mx - 2, my + 3, 4, 10); g.fillRect(mx - 5, my + 6, 10, 4); }
  else if (type === 'coin') { g.fillStyle = '#f6c94e'; g.fillRect(mx - 4, my + 4, 8, 8); g.fillStyle = '#b98525'; g.fillRect(mx - 1, my + 5, 2, 6); }
  else { g.fillStyle = '#3d4e66'; g.fillRect(mx - 5, my + 7, 3, 3); g.fillRect(mx - 1, my + 7, 3, 3); g.fillRect(mx + 3, my + 7, 3, 3); }
}
function drawPickup(g, o, time) {
  const bob = Math.round(Math.sin(time * 3 + o.x * 0.03) * 2);
  const x = Math.round(o.x / 2) * 2, y = Math.round(o.y / 2) * 2 + bob;
  g.fillStyle = 'rgba(8,15,20,.24)'; g.fillRect(x - 9, Math.round(o.y / 2) * 2 + 6, 18, 4);
  if (o.item === 'seed') {
    g.fillStyle = '#173a2a'; g.fillRect(x - 9, y - 9, 18, 18);
    g.fillStyle = '#7bc86c'; g.fillRect(x - 7, y - 6, 14, 12);
    g.fillStyle = '#4b9a55'; g.fillRect(x - 7, y - 6, 14, 3);
    g.fillStyle = '#f6d65a'; g.fillRect(x - 2, y, 4, 4);
    g.fillStyle = '#173a2a'; g.fillRect(x + 3, y - 12, 5, 4); g.fillRect(x + 6, y - 15, 4, 4);
  } else if (o.item === 'potion') {
    g.fillStyle = '#17243b'; g.fillRect(x - 5, y - 13, 10, 5); g.fillRect(x - 7, y - 8, 14, 18);
    g.fillStyle = '#8fd4ff'; g.fillRect(x - 5, y - 5, 10, 12);
    g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x - 4, y - 4, 3, 5);
  } else if (o.item === 'berry') {
    g.fillStyle = '#4a1f2a'; g.fillRect(x - 8, y - 8, 16, 16);
    g.fillStyle = '#e0566b'; g.fillRect(x - 6, y - 6, 12, 12);
    g.fillStyle = '#ff9aa9'; g.fillRect(x - 4, y - 4, 4, 4);
    g.fillStyle = '#4aa052'; g.fillRect(x + 1, y - 10, 6, 4); g.fillRect(x + 5, y - 12, 4, 4);
  } else {
    g.fillStyle = '#7a531c'; g.fillRect(x - 8, y - 8, 16, 16);
    g.fillStyle = '#f6c94e'; g.fillRect(x - 6, y - 6, 12, 12);
    g.fillStyle = '#fff0a0'; g.fillRect(x - 4, y - 4, 4, 4);
  }
  if (Math.sin(time * 4 + o.x) > 0.2) {
    g.fillStyle = '#fff8c2'; g.fillRect(x + 10, y - 14, 3, 3); g.fillRect(x - 13, y - 4, 2, 2);
  }
}
function faceDirObj(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}
function sortYOf(o) {
  if (o.kind === 'player') return o.y + 7;
  if (o.kind === 'tree') return o.sortY;
  if (o.kind === 'house') return o.sortY;
  return o.y + 7;
}

function currentZoom() {
  const portrait = VIEW_W < 640 && VIEW_H > VIEW_W;
  const raw = portrait ? Math.max(VIEW_W / 430, VIEW_H / 570) : Math.max(VIEW_W / 720, VIEW_H / 430);
  return clamp(Math.round(raw * 4) / 4, 1, 3);
}
function drawWorld() {
  const g = wctx, p = state.player, t = mapTime, z = currentZoom();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#16281f'; g.fillRect(0, 0, VIEW_W, VIEW_H);
  const ox = Math.round(VIEW_W / 2 - p.x * z), oy = Math.round(VIEW_H / 2 - p.y * z);
  g.setTransform(z, 0, 0, z, ox, oy);
  const left = -ox / z, right = (VIEW_W - ox) / z, top = -oy / z, bottom = (VIEW_H - oy) / z;
  const tx0 = Math.floor(left / T) - 1, tx1 = Math.floor(right / T) + 1;
  const ty0 = Math.floor(top / T) - 1, ty1 = Math.floor(bottom / T) + 1;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) drawGroundTile(g, tx, ty, t);

  const list = [];
  for (const o of worldObjects) {
    const cx = o.kind === 'house' ? o.x + o.w / 2 : o.tx * T + 16;
    if (cx < left - 100 || cx > right + 100 || o.sortY < top - 30 || o.sortY > bottom + 230) continue;
    list.push(o);
  }
  for (const o of interactables) {
    if (o.kind === 'pickup') {
      if (state.flags.pickups.includes(o.id)) continue;
    } else if (!['guardian', 'healer', 'shop', 'elder', 'sign'].includes(o.kind)) continue;
    if (o.x < left - 70 || o.x > right + 70 || o.y < top - 90 || o.y > bottom + 90) continue;
    list.push(o);
  }
  list.push({ kind: 'player', x: p.x, y: p.y });
  list.sort((a, b) => sortYOf(a) - sortYOf(b));

  for (const o of list) {
    if (o.kind === 'tree') drawTree(g, o.tx, o.ty, hash2(o.tx, o.ty));
    else if (o.kind === 'house') drawHouse(g, o);
    else if (o.kind === 'sign') drawSign(g, o.x, o.y);
    else if (o.kind === 'pickup') drawPickup(g, o, t);
    else if (o.kind === 'guardian') {
      const defeated = !!state.guardians[o.id];
      drawPerson(g, o.x, o.y, o.def.look, faceDirObj(o, p), 0);
      drawMarker(g, o.x, o.y, 'guardian', t, defeated);
    } else if (o.kind === 'healer' || o.kind === 'shop' || o.kind === 'elder') {
      drawPerson(g, o.x, o.y, o.look, faceDirObj(o, p), 0);
      drawMarker(g, o.x, o.y, o.marker, t, false);
    } else if (o.kind === 'player') {
      drawPerson(g, p.x, p.y, 'player', p.dir, playerMoving ? walkPhase : 0);
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/* ============================================================
   DIBUJO DEL COMBATE
   ============================================================ */
let lastBattleW = 0, lastBattleH = 0;
function sizeBattleCanvas() {
  const stage = $('battleStage');
  const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
  if (battleCanvas.width !== w || battleCanvas.height !== h) {
    battleCanvas.width = w; battleCanvas.height = h;
    lastBattleW = w; lastBattleH = h;
    bctx.imageSmoothingEnabled = false;
  }
}
function drawCloud(g, x, y, s, col) {
  g.fillStyle = col;
  g.fillRect(x, y, 14 * s, 4 * s); g.fillRect(x + 3 * s, y - 3 * s, 8 * s, 4 * s);
  g.fillRect(x - 2 * s, y + 1 * s, 18 * s, 2 * s); g.fillRect(x + 1 * s, y + 2 * s, 12 * s, 2 * s);
}
function drawBattleBackdrop(g, w, h, theme, now) {
  const px = Math.max(2, Math.round(Math.min(w, h) / 80));
  if (theme === 'cave') {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1a1b2d'); sky.addColorStop(0.55, '#3b2c33'); sky.addColorStop(1, '#51403c');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // estalactitas
    for (let i = 0; i < 10; i++) {
      const x = (i * 0.118 + 0.02) * w, len = h * (0.12 + ((i * 37) % 11) / 55);
      g.fillStyle = i % 2 ? '#252337' : '#2f2b42';
      g.fillRect(x, 0, 20 * px, len); g.fillRect(x + 5 * px, len, 10 * px, 10 * px); g.fillRect(x + 8 * px, len + 10 * px, 4 * px, 8 * px);
    }
    // pared de roca
    g.fillStyle = '#3a3038';
    for (let i = 0; i < 7; i++) g.fillRect(i * w / 7 - 10, h * 0.40 + (i % 2) * 12, w / 7 + 20, h * 0.16);
    // cristales
    const glow = 0.6 + Math.sin(now / 700) * 0.25;
    g.globalAlpha = glow;
    for (const [fx, fy, cc] of [[0.12, 0.40, '#6fd3d4'], [0.47, 0.36, '#f0a13a'], [0.88, 0.42, '#b58cff']]) {
      const x = fx * w, y = fy * h;
      g.fillStyle = cc; g.fillRect(x - 8 * px, y - 22 * px, 6 * px, 24 * px); g.fillRect(x + 2 * px, y - 30 * px, 6 * px, 32 * px); g.fillRect(x - 2 * px, y - 12 * px, 8 * px, 14 * px);
      g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(x + 3 * px, y - 27 * px, 2 * px, 10 * px);
    }
    g.globalAlpha = 1;
    // suelo
    g.fillStyle = '#5a4b48'; g.fillRect(0, h * 0.55, w, h * 0.45);
    g.fillStyle = '#66544d'; g.fillRect(0, h * 0.55, w, 8);
    for (let i = 0; i < 16; i++) {
      const x = ((i * 0.193 + 0.04) % 1) * w, y = (0.62 + ((i * 0.37) % 0.34)) * h;
      g.fillStyle = i % 3 ? '#4b3f41' : '#74605a'; g.fillRect(x, y, 26 * px, 6 * px);
    }
  } else if (theme === 'lake') {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, '#6ebbe3'); sky.addColorStop(1, '#d9f2f1');
    g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.6);
    g.fillStyle = '#fff1b8'; g.beginPath(); g.arc(w * 0.82, h * 0.16, Math.min(w, h) * 0.07, 0, Math.PI * 2); g.fill();
    drawCloud(g, w * 0.12, h * 0.15, px, 'rgba(255,255,255,.8)'); drawCloud(g, w * 0.50, h * 0.09, Math.max(2, px - 1), 'rgba(255,255,255,.65)');
    g.fillStyle = '#6ea79a'; g.fillRect(0, h * 0.36, w, h * 0.1);
    g.fillStyle = '#82b8a5'; g.fillRect(w * 0.15, h * 0.31, w * 0.25, h * 0.06); g.fillRect(w * 0.70, h * 0.32, w * 0.22, h * 0.05);
    // agua
    const water = g.createLinearGradient(0, h * 0.44, 0, h * 0.8);
    water.addColorStop(0, '#4a9cc4'); water.addColorStop(1, '#2e77a6');
    g.fillStyle = water; g.fillRect(0, h * 0.44, w, h * 0.4);
    for (let i = 0; i < 22; i++) {
      const yy = h * (0.47 + ((i * 0.093) % 0.32));
      const xx = ((i * 0.241 + Math.sin(now / 1400 + i) * 0.012) % 1) * w;
      g.fillStyle = i % 3 ? 'rgba(160,224,237,.65)' : 'rgba(220,247,248,.7)';
      g.fillRect(xx, yy, (14 + (i % 4) * 8) * px, 2 * px + 2);
    }
    // orilla / embarcadero
    g.fillStyle = '#d8c28b'; g.fillRect(0, h * 0.80, w, h * 0.2);
    g.fillStyle = '#c3aa72'; g.fillRect(0, h * 0.80, w, 6);
    g.fillStyle = '#a9774b'; g.fillRect(w * 0.52, h * 0.72, w * 0.48, h * 0.11);
    g.fillStyle = '#c18c5c'; g.fillRect(w * 0.52, h * 0.74, w * 0.48, h * 0.07);
    g.fillStyle = '#8e623c';
    for (let i = 0; i < 7; i++) g.fillRect(w * 0.52 + i * w * 0.07, h * 0.74, 2 * px, h * 0.07);
    g.fillStyle = '#7b5533'; g.fillRect(w * 0.54, h * 0.88, 8 * px, h * 0.12); g.fillRect(w * 0.96, h * 0.88, 8 * px, h * 0.12);
  } else if (theme === 'forest') {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#3f7c70'); sky.addColorStop(0.5, '#7fbc9a'); sky.addColorStop(1, '#3c7042');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // haces de luz
    g.save(); g.globalAlpha = 0.16; g.fillStyle = '#fff3b0';
    for (let i = 0; i < 5; i++) { const x = w * (0.10 + i * 0.19); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * 0.08, 0); g.lineTo(x + w * 0.22, h * 0.8); g.lineTo(x + w * 0.06, h * 0.8); g.closePath(); g.fill(); }
    g.restore();
    // árboles lejanos
    for (let i = 0; i < 9; i++) {
      const x = (i * 0.127 + 0.03) * w, tw = 14 * px + (i % 2) * 6;
      g.fillStyle = i % 2 ? '#244d40' : '#2c5b49'; g.fillRect(x, h * 0.08, tw, h * 0.62);
      g.fillStyle = '#1e4238'; g.fillRect(x - tw, h * 0.05, tw * 3, h * 0.2); g.fillRect(x - tw * 1.5, h * 0.02, tw * 4, h * 0.12);
    }
    // suelo
    g.fillStyle = '#3f7546'; g.fillRect(0, h * 0.58, w, h * 0.42);
    g.fillStyle = '#4a8450'; g.fillRect(0, h * 0.58, w, 8);
    for (let i = 0; i < 24; i++) {
      const x = ((i * 0.173 + 0.03) % 1) * w, y = (0.62 + ((i * 0.29) % 0.33)) * h;
      g.fillStyle = i % 3 ? '#2f6239' : '#5a9960'; g.fillRect(x, y, 4 * px, 12 * px); g.fillRect(x + 6 * px, y + 4 * px, 4 * px, 8 * px);
    }
  } else {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#79c6e6'); sky.addColorStop(1, '#d8f0d4');
    g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.62);
    g.fillStyle = '#fff2b0'; g.beginPath(); g.arc(w * 0.84, h * 0.16, Math.min(w, h) * 0.075, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,244,186,.28)'; g.beginPath(); g.arc(w * 0.84, h * 0.16, Math.min(w, h) * 0.13, 0, Math.PI * 2); g.fill();
    drawCloud(g, w * 0.08, h * 0.14, px, 'rgba(255,255,255,.85)'); drawCloud(g, w * 0.43, h * 0.08, Math.max(2, px - 1), 'rgba(255,255,255,.7)');
    // colinas
    g.fillStyle = '#8abf86'; g.beginPath(); g.ellipse(w * 0.20, h * 0.57, w * 0.36, h * 0.19, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(w * 0.78, h * 0.58, w * 0.42, h * 0.21, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6da86f'; g.beginPath(); g.ellipse(w * 0.55, h * 0.61, w * 0.34, h * 0.13, 0, 0, Math.PI * 2); g.fill();
    // suelo
    g.fillStyle = '#80bb61'; g.fillRect(0, h * 0.6, w, h * 0.4);
    g.fillStyle = '#8cc66b'; g.fillRect(0, h * 0.6, w, 10);
    g.fillStyle = '#d5bd84'; g.beginPath(); g.ellipse(w * 0.27, h * 0.78, w * 0.22, h * 0.12, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e0ca95'; g.beginPath(); g.ellipse(w * 0.73, h * 0.56, w * 0.2, h * 0.09, 0, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 26; i++) {
      const x = ((i * 0.167 + 0.02) % 1) * w, y = (0.66 + ((i * 0.317) % 0.3)) * h;
      g.fillStyle = i % 3 ? '#5c9c4d' : '#a6db7e'; g.fillRect(x, y, 4 * px, 10 * px + (i % 3) * 4); g.fillRect(x + 5 * px, y + 4 * px, 4 * px, 7 * px);
      if (i % 4 === 0) { g.fillStyle = ['#fff1c4', '#ffd0d8'][i % 8 ? 0 : 1]; g.fillRect(x + 1, y - 5, 6, 6); }
    }
  }
}
function drawBattle(time) {
  if (!battle || !battle.enemy) return;
  sizeBattleCanvas();
  const g = bctx, w = battleCanvas.width, h = battleCanvas.height;
  if (!w || !h) return;
  g.imageSmoothingEnabled = false;
  const now = time || performance.now();
  drawBattleBackdrop(g, w, h, battle.theme || 'meadow', now);

  const active = activeCreature();
  if (!active) return;
  const s = Math.max(2, Math.floor(Math.min(w * 0.22, h * 0.30) / 16));
  const eX = w * 0.72, eY = h * 0.42, pX = w * 0.27, pY = h * 0.69;
  // plataformas
  g.fillStyle = 'rgba(15,30,20,.22)';
  g.beginPath(); g.ellipse(eX, eY + s * 5.6, s * 7.2, s * 2.0, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(pX, pY + s * 5.6, s * 8.0, s * 2.2, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.14)';
  g.beginPath(); g.ellipse(eX, eY + s * 5.3, s * 5.4, s * 1.3, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(pX, pY + s * 5.3, s * 6.0, s * 1.4, 0, 0, Math.PI * 2); g.fill();

  // partículas ambientales
  for (let i = 0; i < 10; i++) {
    const ax = ((i * 0.173 + Math.sin(now / 2300 + i) * 0.03 + 1) % 1) * w;
    const ay = ((i * 0.31 + (now / 9000) * (0.4 + (i % 3) * 0.2)) % 1) * h * 0.72;
    g.fillStyle = (battle.theme === 'cave') ? 'rgba(140,230,220,.55)' : (battle.theme === 'forest') ? 'rgba(225,255,180,.55)' : 'rgba(255,250,210,.6)';
    g.fillRect(Math.round(ax), Math.round(ay), 3, 3);
  }

  const fx = battle.fx || {};
  const bobE = Math.round(Math.sin(now / 460 + 1.3) * s * 0.18);
  const bobP = Math.round(Math.sin(now / 430) * s * 0.16);
  let eOffX = 0, eOffY = bobE, pOffX = 0, pOffY = bobP;
  let eFlash = false, pFlash = false;
  const lung = (dt, dur) => dt >= 0 && dt < dur ? Math.sin((dt / dur) * Math.PI) : 0;
  const push = lung(now - fx.playerAttack, 300);
  if (push > 0) { pOffX += (eX - pX) * 0.22 * push; pOffY += (eY - pY) * 0.22 * push; }
  const ePush = lung(now - fx.enemyAttack, 300);
  if (ePush > 0) { eOffX += (pX - eX) * 0.2 * ePush; eOffY += (pY - eY) * 0.2 * ePush; }
  if (fx.enemyHit && now - fx.enemyHit >= 0 && now - fx.enemyHit < 380) {
    const dt = now - fx.enemyHit;
    eFlash = Math.floor(dt / 55) % 2 === 0;
    eOffX += Math.round(Math.sin(dt / 22) * s * 0.35);
  }
  if (fx.playerHit && now - fx.playerHit >= 0 && now - fx.playerHit < 380) {
    const dt = now - fx.playerHit;
    pFlash = Math.floor(dt / 55) % 2 === 0;
    pOffX += Math.round(Math.sin(dt / 22) * s * 0.35);
  }

  // sprites
  drawSprite(g, sp(battle.enemy).sprite, eX + eOffX, eY + eOffY, s, true, eFlash ? 0.35 : 1);
  drawSprite(g, sp(active).sprite, pX + pOffX, pY + pOffY, s, false, pFlash ? 0.35 : 1);

  // partículas de impacto
  for (const [key, cx, cy] of [['enemyHit', eX, eY], ['playerHit', pX, pY]]) {
    const dt = now - fx[key];
    if (dt >= 0 && dt < 430) {
      const prog = dt / 430;
      for (let i = 0; i < 7; i++) {
        const ang = i * 0.9 + 0.4, dist = s * (2 + prog * 5.5);
        const px2 = cx + Math.cos(ang) * dist, py2 = cy + Math.sin(ang) * dist * 0.7 - prog * s;
        g.fillStyle = i % 2 ? '#fff3a8' : '#ffffff'; g.globalAlpha = 1 - prog;
        g.fillRect(Math.round(px2) - 2, Math.round(py2) - 2, 5, 5);
      }
      g.globalAlpha = 1;
    }
  }

  // semilla mágica viajando
  if (fx.seed) {
    const dt = now - fx.seed;
    if (dt >= 0 && dt <= 640) {
      const t = clamp(dt / 560, 0, 1);
      const sx = pX, sy = pY - s * 2, ex = eX, ey = eY - s;
      const mx = (sx + ex) / 2, my = Math.min(sy, ey) - h * 0.28;
      const qx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * mx + t * t * ex;
      const qy = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * my + t * t * ey;
      g.fillStyle = 'rgba(255,255,220,.35)';
      for (let i = 1; i <= 3; i++) {
        const tt = Math.max(0, t - i * 0.05);
        const tx = (1 - tt) * (1 - tt) * sx + 2 * (1 - tt) * tt * mx + tt * tt * ex;
        const ty = (1 - tt) * (1 - tt) * sy + 2 * (1 - tt) * tt * my + tt * tt * ey;
        g.fillRect(Math.round(tx) - 3, Math.round(ty) - 3, 6, 6);
      }
      g.save();
      g.translate(Math.round(qx), Math.round(qy));
      g.rotate(dt / 70);
      g.fillStyle = '#143526'; g.fillRect(-10, -12, 20, 24);
      g.fillStyle = '#7bc86c'; g.fillRect(-7, -9, 14, 18);
      g.fillStyle = '#4b9a55'; g.fillRect(-7, -9, 14, 5);
      g.fillStyle = '#f6d65a'; g.fillRect(-2, -2, 4, 7);
      g.restore();
      if (t >= 1) {
        g.fillStyle = '#fff6c8';
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + dt / 140; g.fillRect(Math.round(eX + Math.cos(a) * s * 2.4), Math.round(eY + Math.sin(a) * s * 1.9), 5, 5); }
      }
    }
  }
  // indicador de rodilla si el resultado está oculto
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/* ============================================================
   INTERFAZ: título, HUD y avisos
   ============================================================ */
let state = null;
let mode = 'title';
let selectedStarter = null;
let modalKind = null;
let battle = null;
let toastTimer = 0;
let promptCache = '';
let hudCache = {};
let miniSpriteCache = '';
const keys = { up: false, down: false, left: false, right: false };

function showToast(text, ms = 2400) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function isTouchHint() {
  try { return window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900; } catch (_) { return window.innerWidth <= 900; }
}
function setPlayingChrome(on) {
  document.body.classList.toggle('playing', !!on);
  $('hud').classList.toggle('hidden', !on);
  if (!on) {
    $('prompt').classList.add('hidden');
    $('actionBtn').classList.remove('ready');
    promptCache = '';
  }
}
function clearKeys() { for (const k in keys) keys[k] = false; playerMoving = false; }
function resetRuntime() {
  clearKeys();
  walkPhase = 0; grassMeter = 0; nextEncounter = randInt(70, 135); encounterCooldown = 0.6;
  promptCache = ''; hudCache = {}; miniSpriteCache = '';
  clearBattleTimers();
  closeBattleSub(true);
}
function paintMiniActive() {
  if (!state || !state.team.length) return;
  const active = state.team[0];
  const spr = sp(active).sprite;
  if (miniSpriteCache === spr) return;
  miniSpriteCache = spr;
  paintMini($('miniActive'), spr, '#dfe7cd');
}
function updateHud() {
  if (!state) return;
  const p = state.player;
  const loc = locationAt(p.x, p.y);
  const gCount = guardianCount();
  const goal = `Guardián ${gCount}/3 · ${state.coins} monedas`;
  if (hudCache.loc !== loc) { hudCache.loc = loc; $('locName').textContent = loc; }
  if (hudCache.goal !== goal) { hudCache.goal = goal; $('locGoal').textContent = goal; }
  const active = state.team[0];
  if (active) {
    const mx = maxHpOf(active);
    const name = sp(active).name + (state.team.length > 1 ? ` · ${state.team.length}/4` : '');
    const info = `Nv. ${active.lvl} · ${active.hp}/${mx} PS`;
    if (hudCache.miniName !== name) { hudCache.miniName = name; $('miniName').textContent = name; }
    if (hudCache.miniInfo !== info) { hudCache.miniInfo = info; $('miniInfo').textContent = info; }
    const hpPct = pct(active.hp, mx);
    if (hudCache.miniHp !== hpPct) {
      hudCache.miniHp = hpPct;
      $('miniHp').style.width = hpPct + '%';
      $('miniHp').style.background = hpPct > 50 ? 'var(--good)' : hpPct > 22 ? '#e3b13c' : 'var(--bad)';
    }
    paintMiniActive();
  }
}

/* ---------- pantalla de título ---------- */
function selectStarter(id) {
  if (mode !== 'title') return;
  selectedStarter = id;
  document.querySelectorAll('.starterCard').forEach(c => c.classList.toggle('selected', c.dataset.id === id));
  const btn = $('confirmStarter');
  btn.disabled = false;
  btn.textContent = `Comenzar con ${SPECIES[id].name}`;
}
function renderStarterCards() {
  const wrap = $('starterCards');
  wrap.innerHTML = '';
  for (const id of STARTERS) {
    const s = SPECIES[id];
    const card = document.createElement('div');
    card.className = 'starterCard' + (selectedStarter === id ? ' selected' : '');
    card.dataset.id = id;
    card.setAttribute('role', 'button'); card.tabIndex = 0;
    card.innerHTML = `<canvas class="starterArt" width="96" height="96" data-sprite="${s.sprite}" aria-hidden="true"></canvas>
      <div class="starterInfo">
        <h3 class="starterName">${esc(s.name)}</h3>
        <span class="typeBadge ${s.type}">${TYPE_NAMES[s.type]}</span>
        <p class="starterDesc">${esc(s.desc || '')}</p>
        <p class="starterDesc"><b>Fuerte contra:</b> ${TYPE_STRONG[s.type]} · <b>Débil ante:</b> ${TYPE_WEAK[s.type]}</p>
        <ul class="starterMoves">${s.moves.map(m => `<li>${esc(MOVES[m].name)}</li>`).join('')}</ul>
      </div>`;
    card.addEventListener('click', () => selectStarter(id));
    card.addEventListener('dblclick', () => { selectStarter(id); beginNewGame(); });
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectStarter(id); } });
    wrap.appendChild(card);
  }
  wrap.querySelectorAll('canvas[data-sprite]').forEach(cv => paintMini(cv, cv.dataset.sprite, null));
}
function refreshContinueButton() {
  const has = !!readSave();
  $('continueBtn').classList.toggle('hidden', !has);
}
function showTitle() {
  clearBattleTimers();
  closeBattleSub(true);
  battle = null;
  selectedStarter = null;
  modalKind = null;
  mode = 'title';
  $('battle').classList.add('hidden');
  $('endingOverlay').classList.add('hidden');
  $('modal').classList.add('hidden');
  $('titleOverlay').classList.remove('hidden');
  $('titleOverlay').scrollTop = 0;
  setPlayingChrome(false);
  $('confirmStarter').disabled = true;
  $('confirmStarter').textContent = 'Comenzar aventura';
  renderStarterCards();
  refreshContinueButton();
  if (!state) state = createState('sprig');
  clearKeys();
  updatePrompt();
  drawWorld();
}
function beginNewGame() {
  if (mode !== 'title' || !selectedStarter) return;
  const starterName = SPECIES[selectedStarter].name;
  state = createState(selectedStarter);
  resetRuntime();
  mode = 'world';
  $('titleOverlay').classList.add('hidden');
  setPlayingChrome(true);
  saveGame(true);
  updateHud();
  updatePrompt();
  drawWorld();
  showToast(`¡${starterName} se unió a tu equipo! Explora el valle.`, 3200);
}
function continueGame() {
  const loaded = readSave();
  if (!loaded) { showToast('No hay ninguna partida guardada'); refreshContinueButton(); return; }
  resetRuntime();
  state = loaded;
  if (!canStand(state.player.x, state.player.y)) { state.player.x = START_X; state.player.y = START_Y; state.player.dir = 'down'; }
  mode = 'world';
  $('titleOverlay').classList.add('hidden');
  $('modal').classList.add('hidden');
  $('battle').classList.add('hidden');
  $('endingOverlay').classList.add('hidden');
  setPlayingChrome(true);
  updateHud();
  updatePrompt();
  drawWorld();
  showToast('Partida cargada ✓', 1800);
}

/* ============================================================
   PANELES: menú, equipo, mochila, tienda y ayuda
   ============================================================ */
function openModal(kind) {
  if (mode !== 'world' && mode !== 'panel') return;
  if (!state) return;
  modalKind = kind;
  mode = 'panel';
  clearKeys();
  renderModal();
  $('modal').classList.remove('hidden');
  setPlayingChrome(false);
  $('modalBox').scrollTop = 0;
}
function closeModal() {
  if (mode !== 'panel') return;
  modalKind = null;
  $('modal').classList.add('hidden');
  mode = 'world';
  setPlayingChrome(true);
  updateHud();
  updatePrompt();
}
function useFieldItem(item) {
  if (!state) return;
  const active = state.team[0], max = maxHpOf(active);
  if ((state.items[item] || 0) <= 0) { showToast('No te quedan unidades'); return; }
  if (active.hp >= max) { showToast('Tu criatura líder ya tiene los PS al máximo'); return; }
  const heal = item === 'potion' ? 30 : 15;
  const before = active.hp;
  active.hp = Math.min(max, active.hp + heal);
  state.items[item]--;
  saveGame(true);
  updateHud();
  showToast(`${ITEM_INFO[item].name}: +${active.hp - before} PS`);
  renderModal();
}
function buyItem(item) {
  const row = SHOP.find(r => r.item === item);
  if (!row) return;
  if (state.coins < row.price) { showToast('No tienes monedas suficientes'); return; }
  if (state.items[item] >= 99) { showToast('No puedes llevar más'); return; }
  state.coins -= row.price;
  state.items[item]++;
  saveGame(true);
  updateHud();
  showToast(`Compraste ${ITEM_INFO[item].name}`);
  renderModal();
}
function teamCardHtml(c, i) {
  const s = sp(c), max = maxHpOf(c), hpPct = pct(c.hp, max);
  const need = xpNeed(c.lvl), xpPct = c.lvl >= MAX_LEVEL ? 100 : pct(c.xp, need);
  const hpCls = hpPct > 50 ? '' : hpPct > 22 ? ' mid' : ' low';
  let evo = '';
  if (c.lvl >= MAX_LEVEL) evo = ' · Nivel máximo';
  else if (s.evolveTo) evo = ` · Evoluciona en Nv. ${s.evolveLvl}`;
  const moves = s.moves.map(mid => `${MOVES[mid].name} (${MOVES[mid].power})`).join(' · ');
  return `<div class="teamCard${i === 0 ? ' active' : ''}">
    <canvas class="teamArt" width="62" height="62" data-sprite="${s.sprite}" aria-hidden="true"></canvas>
    <div class="teamBody">
      <div class="teamTop"><b>${esc(s.name)}</b><span>Nv. ${c.lvl}</span></div>
      <span class="typeBadge ${s.type}">${TYPE_NAMES[s.type]}</span>
      <div class="hpTrack${hpCls}"><i style="width:${hpPct}%"></i></div>
      <div class="teamStats">PS ${c.hp}/${max} · ATQ ${atkOf(c)} · DEF ${defOf(c)}</div>
      <div class="xpTrack"><i style="width:${xpPct}%"></i></div>
      <div class="teamStats">EXP ${c.xp}/${need}${evo}</div>
      <div class="teamMoves">${esc(moves)}</div>
      <div class="teamBtns">${i === 0 ? '<span class="typeBadge normal">LÍDER</span>' : `<button class="btn small primary" type="button" data-act="lead" data-idx="${i}">Hacer líder</button>`}</div>
    </div>
  </div>`;
}
function renderModal() {
  if (!modalKind || !state) return;
  const title = $('modalTitle'), body = $('modalBody');
  let html = '';
  if (modalKind === 'menu') {
    title.textContent = 'Menú';
    html = `<div class="menuGrid">
      <button class="menuBtn" type="button" data-act="team"><b>♟ Equipo</b><small>Consulta estado, movimientos y elige líder.</small></button>
      <button class="menuBtn" type="button" data-act="bag"><b>▣ Mochila</b><small>Usa pociones y bayas; revisa tus semillas.</small></button>
      <button class="menuBtn" type="button" data-act="save"><b>▣ Guardar partida</b><small>Guarda tu progreso en este dispositivo.</small></button>
      <button class="menuBtn" type="button" data-act="help"><b>? Cómo jugar</b><small>Controles, tipos y consejos.</small></button>
      <button class="menuBtn wide danger" type="button" data-act="title"><b>Volver al título</b><small>La partida guardada se conserva.</small></button>
    </div>
    <div class="menuFoot">Exploración: ${formatTime(state.time)} · Guardianes ${guardianCount()}/3 · ${state.coins} monedas</div>`;
  } else if (modalKind === 'team') {
    title.textContent = `Equipo (${state.team.length}/${MAX_TEAM})`;
    html = `<div class="teamGrid">${state.team.map(teamCardHtml).join('')}</div>
      <div class="menuFoot">La criatura líder es la primera de la lista. En combate puedes cambiar de criatura.</div>`;
  } else if (modalKind === 'bag') {
    title.textContent = 'Mochila';
    const active = state.team[0], max = maxHpOf(active);
    html = `<div class="shopHead"><span>Monedas</span><b>${state.coins}</b></div>`;
    for (const item of ['seed', 'potion', 'berry']) {
      const info = ITEM_INFO[item], count = state.items[item] || 0;
      let btn = '';
      if (item !== 'seed') {
        const full = active.hp >= max;
        btn = `<button class="btn small primary" type="button" data-act="useItem" data-item="${item}" ${count <= 0 || full ? 'disabled' : ''}>Usar</button>`;
      }
      html += `<div class="listRow"><div class="itemGlyph">${info.glyph}</div>
        <div class="rowText"><b>${esc(info.name)}</b><small>${esc(info.desc)}</small></div>
        <span class="countPill">×${count}</span>${btn}</div>`;
    }
    html += `<div class="menuFoot">Líder: ${esc(sp(active).name)} · ${active.hp}/${max} PS. Las semillas se usan en combate.</div>`;
  } else if (modalKind === 'shop') {
    title.textContent = 'Tienda de Tomo';
    html = `<div class="shopHead"><span>Monedas disponibles</span><b>${state.coins}</b></div>`;
    for (const row of SHOP) {
      const info = ITEM_INFO[row.item];
      html += `<div class="listRow"><div class="itemGlyph">${info.glyph}</div>
        <div class="rowText"><b>${esc(info.name)}</b><small>${esc(info.desc)}</small></div>
        <button class="btn small primary" type="button" data-act="buy" data-item="${row.item}" ${state.coins < row.price ? 'disabled' : ''}>Comprar · ${row.price}</button></div>`;
    }
    html += `<div class="menuFoot">Gana monedas combatiendo criaturas salvajes y venciendo guardianes.</div>`;
  } else if (modalKind === 'help') {
    title.textContent = 'Cómo jugar';
    html = `<div class="helpBlock"><b>Controles</b><br>
      • Muévete con <b>WASD</b> o las <b>flechas</b>; en pantalla táctil usa la cruceta.<br>
      • Interactúa con <b>E</b>, <b>Espacio</b> o el botón <b>A</b>.<br>
      • <b>1–4</b> usan ataques en combate. <b>Esc</b> abre el menú o cierra paneles.<br>
      • También puedes pulsar los botones de Equipo, Mochila y Menú.</div>
      <div class="helpBlock"><b>Ventajas de tipo</b>
        <div class="chartRow"><span class="typeBadge plant">PLANTA</span><span class="arrow">▶</span><span class="typeBadge water">AGUA</span><span class="arrow">▶</span><span class="typeBadge fire">FUEGO</span><span class="arrow">▶</span><span class="typeBadge plant">PLANTA</span></div>
        Cada tipo pega <b>×1.5</b> al siguiente y <b>×0.67</b> al anterior. Normal no tiene ventaja ni desventaja.</div>
      <div class="helpBlock"><b>Capturar y evolucionar</b><br>
        • Debilita a una criatura salvaje y lanza una <b>semilla mágica</b>; cuanto menos PS le queden, más fácil será.<br>
        • Tu equipo admite hasta <b>4 criaturas</b>. Los guardianes no se pueden capturar.<br>
        • Al ganar experiencia tus criaturas suben de nivel. Brotil, Cendrix y Gotita evolucionan al <b>Nv. 7</b>; las salvajes al <b>Nv. 8</b>.</div>
      <div class="helpBlock"><b>El valle</b><br>
        Lía cura gratis junto a la fuente de Aldea Lumen y Tomo vende objetos. Enfréntate a los guardianes <b>Terrano</b> (Caverna, Fuego), <b>Silvana</b> (Bosque, Planta) y <b>Marina</b> (Lago, Agua) para completar la aventura.</div>`;
  } else {
    title.textContent = 'Menú';
    html = '<div class="menuFoot">Nada que mostrar.</div>';
  }
  body.innerHTML = html;
  body.querySelectorAll('canvas[data-sprite]').forEach(cv => paintMini(cv, cv.dataset.sprite, '#e7ecd6'));
  body.querySelectorAll('[data-act]').forEach(el => {
    el.onclick = () => {
      const act = el.dataset.act;
      if (act === 'team') openModal('team');
      else if (act === 'bag') openModal('bag');
      else if (act === 'save') { saveGame(true); renderModal(); showToast('Partida guardada ✓'); }
      else if (act === 'help') openModal('help');
      else if (act === 'title') { closeModal(); showTitle(); }
      else if (act === 'lead') {
        const idx = Number(el.dataset.idx);
        if (idx > 0 && idx < state.team.length) {
          const c = state.team.splice(idx, 1)[0];
          state.team.unshift(c);
          saveGame(true);
          updateHud();
          renderModal();
          showToast(`${sp(c).name} ahora es tu líder`);
        }
      }
      else if (act === 'useItem') useFieldItem(el.dataset.item);
      else if (act === 'buy') buyItem(el.dataset.item);
    };
  });
}

/* ============================================================
   ENTRADA, INTERACCIÓN Y MOVIMIENTO
   ============================================================ */
function nearestInteractable() {
  if (!state) return null;
  const p = state.player;
  let best = null, bestD = Infinity;
  for (const o of interactables) {
    if (o.kind === 'pickup' && state.flags.pickups.includes(o.id)) continue;
    if (!['guardian', 'healer', 'shop', 'elder', 'sign', 'pickup'].includes(o.kind)) continue;
    const d = Math.hypot(p.x - o.x, p.y - o.y);
    if (d <= (o.r || 46) && d < bestD) { best = o; bestD = d; }
  }
  return best;
}
function interactLabel(o) {
  if (o.kind === 'guardian') {
    if (state.guardians[o.id]) return `Hablar con ${o.def.full}`;
    const gs = sp({ id: o.def.creature });
    return `Desafiar a ${o.def.full} · ${TYPE_NAMES[gs.type]} Nv. ${o.def.lvl}`;
  }
  return o.label || 'Interactuar';
}
function updatePrompt() {
  const el = $('prompt'), ab = $('actionBtn');
  if (mode !== 'world' || !state) {
    if (!el.classList.contains('hidden')) el.classList.add('hidden');
    ab.classList.remove('ready');
    promptCache = '';
    return;
  }
  const it = nearestInteractable();
  if (!it) {
    if (!el.classList.contains('hidden')) el.classList.add('hidden');
    ab.classList.remove('ready');
    promptCache = '';
    return;
  }
  const touch = isTouchHint();
  const label = interactLabel(it);
  const cacheKey = (touch ? 'T|' : 'D|') + label;
  if (promptCache !== cacheKey) {
    promptCache = cacheKey;
    el.innerHTML = `<b>${touch ? 'A' : 'E'}</b> · ${esc(label)}`;
  }
  el.classList.remove('hidden');
  ab.classList.add('ready');
}
function interact() {
  if (mode !== 'world' || !state) return;
  const o = nearestInteractable();
  if (!o) return;
  if (o.kind === 'pickup') {
    if (state.flags.pickups.includes(o.id)) return;
    state.flags.pickups.push(o.id);
    if (o.item === 'coin') state.coins = clamp(state.coins + o.qty, 0, 9999);
    else state.items[o.item] = clamp((state.items[o.item] || 0) + o.qty, 0, 99);
    saveGame(true);
    updateHud();
    promptCache = '';
    updatePrompt();
    showToast(`Obtuviste ${ITEM_INFO[o.item].name} ×${o.qty}`);
    return;
  }
  if (o.kind === 'sign') { showToast(o.text, 4600); return; }
  if (o.kind === 'guardian') {
    if (state.guardians[o.id]) { showToast(`«${o.def.thanks}»`, 4600); return; }
    startGuardianBattle(o.id);
    return;
  }
  if (o.kind === 'healer' || o.kind === 'shop' || o.kind === 'elder') {
    if (typeof o.talk === 'function') o.talk();
  }
}
function updateWorld(dt) {
  if (mode !== 'world' || !state) return;
  const p = state.player;
  encounterCooldown = Math.max(0, encounterCooldown - dt);
  let dx = 0, dy = 0;
  if (keys.left) dx -= 1;
  if (keys.right) dx += 1;
  if (keys.up) dy -= 1;
  if (keys.down) dy += 1;
  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len; dy /= len;
    const spd = 120, dist = spd * dt;
    let moved = false;
    const nx = p.x + dx * dist, ny = p.y + dy * dist;
    if (canStand(nx, p.y)) { p.x = nx; moved = true; }
    if (canStand(p.x, ny)) { p.y = ny; moved = true; }
    if (moved) {
      if (Math.abs(dx) > Math.abs(dy)) p.dir = dx < 0 ? 'left' : 'right';
      else if (dy !== 0) p.dir = dy < 0 ? 'up' : 'down';
      playerMoving = true;
      walkPhase += dt * 7;
      if (isInTallGrass(p.x, p.y)) {
        if (encounterCooldown <= 0) {
          grassMeter += dist;
          if (grassMeter >= nextEncounter) {
            grassMeter = 0; nextEncounter = randInt(70, 130); encounterCooldown = 0.6;
            startWildBattle(zoneAt(p.x, p.y));
            return;
          }
        }
      } else {
        grassMeter = Math.max(0, grassMeter - dist * 0.35);
      }
    } else {
      playerMoving = false;
    }
  } else {
    playerMoving = false;
  }
  state.time += dt;
  updateHud();
  updatePrompt();
}

const MOVE_CODES = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
function setupInput() {
  window.addEventListener('keydown', e => {
    const dir = MOVE_CODES[e.code];
    if (mode === 'world') {
      if (dir) { keys[dir] = true; e.preventDefault(); return; }
      if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) interact(); return; }
      if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) { e.preventDefault(); openModal('menu'); return; }
      if (e.code === 'KeyT' && !e.repeat) { openModal('team'); return; }
      if (e.code === 'KeyB' && !e.repeat) { openModal('bag'); return; }
    } else if (mode === 'title') {
      if (e.code === 'Enter' && selectedStarter && !e.repeat) { e.preventDefault(); beginNewGame(); }
    } else if (mode === 'panel') {
      if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); closeModal(); }
    } else if (mode === 'battle') {
      if (e.code === 'Escape' && !e.repeat) {
        if (!$('battleSub').classList.contains('hidden')) {
          e.preventDefault();
          if (!battle || !battle.forced) closeBattleSub();
        }
      }
      if (/^Digit[1-4]$/.test(e.code) && !e.repeat) {
        if (!$('battleSub').classList.contains('hidden')) return;
        const i = Number(e.code.slice(-1)) - 1;
        const btn = document.querySelectorAll('#attackGrid .attackBtn')[i];
        if (btn && !btn.disabled) btn.click();
      }
    }
  });
  window.addEventListener('keyup', e => {
    const dir = MOVE_CODES[e.code];
    if (dir) keys[dir] = false;
  });
  window.addEventListener('blur', clearKeys);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearKeys(); });

  document.querySelectorAll('#dpad [data-dir]').forEach(btn => {
    const dir = btn.dataset.dir;
    const press = e => {
      e.preventDefault();
      if (mode !== 'world') return;
      keys[dir] = true;
      btn.classList.add('down');
      try { btn.setPointerCapture(e.pointerId); } catch (_) { /* opcional */ }
    };
    const release = () => { keys[dir] = false; btn.classList.remove('down'); };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });
  $('actionBtn').addEventListener('click', e => { e.preventDefault(); if (mode === 'world') interact(); });
  $('seedBtn').onclick = useSeedBattle;
  $('potionBtn').onclick = usePotionBattle;
  $('fleeBtn').onclick = tryFlee;
  $('switchBtn').onclick = () => {
    if (!battle || battle.busy || battle.ended || mode !== 'battle') return;
    openBattleSub('switch', false);
  };
  $('teamBtn').onclick = () => openModal('team');
  $('bagBtn').onclick = () => openModal('bag');
  $('menuBtn').onclick = () => openModal('menu');
  $('confirmStarter').onclick = beginNewGame;
  $('continueBtn').onclick = continueGame;
  $('modalClose').onclick = closeModal;
  $('modal').addEventListener('click', e => { if (e.target === $('modal')) closeModal(); });
  $('keepPlayingBtn').onclick = () => {
    if (mode !== 'ending') return;
    $('endingOverlay').classList.add('hidden');
    mode = 'world';
    setPlayingChrome(true);
    clearKeys();
    updateHud();
    updatePrompt();
    drawWorld();
  };
  $('endingTitleBtn').onclick = () => {
    if (mode !== 'ending') return;
    $('endingOverlay').classList.add('hidden');
    showTitle();
  };
  document.addEventListener('contextmenu', e => {
    if (e.target && (e.target.closest('#dpad') || e.target.closest('#actionBtn') || e.target.id === 'worldCanvas')) e.preventDefault();
  });
}
function onResize() {
  VIEW_W = Math.max(1, window.innerWidth); VIEW_H = Math.max(1, window.innerHeight);
  worldCanvas.width = VIEW_W; worldCanvas.height = VIEW_H;
  wctx.imageSmoothingEnabled = false;
  if (mode === 'battle') sizeBattleCanvas();
}

/* ============================================================
   COMBATE: lógica, interfaz y resolución de turnos
   ============================================================ */
let battleSeq = 0;

function activeCreature() {
  return state && state.team && state.team.length ? state.team[0] : null;
}
function speedOf(c) { return sp(c).atk * 2 + c.lvl; }
function aliveCount() { return state ? state.team.filter(c => c.hp > 0).length : 0; }
function clearBattleTimers() {
  if (battle && Array.isArray(battle.timers)) {
    battle.timers.forEach(id => clearTimeout(id));
    battle.timers = [];
  }
}
function bLater(fn, ms) {
  if (!battle) return;
  const token = battle.token;
  const id = setTimeout(() => {
    if (!battle || battle.token !== token) return;
    fn();
  }, ms);
  battle.timers.push(id);
}
function logBattle(text) {
  const el = $('battleLog');
  if (el) el.textContent = text;
}
function badgesFor(c) {
  const s = sp(c);
  return `<span class="typeBadge ${s.type}">${TYPE_NAMES[s.type]}</span>`;
}
function moveButtonClass(move) {
  const map = { plant: 'tPlant', fire: 'tFire', water: 'tWater', normal: 'tNormal' };
  return map[move.type] || 'tNormal';
}
function buildWildEnemy(zone) {
  const tables = {
    meadow: [['moss', 4, 6], ['fenne', 4, 6], ['fin', 4, 6]],
    cave: [['fenne', 5, 8], ['moss', 5, 7], ['fin', 5, 7]],
    forest: [['moss', 7, 9], ['fenne', 7, 9], ['fin', 7, 9]],
    lake: [['fin', 8, 10], ['moss', 8, 10], ['fenne', 8, 10]]
  };
  const table = tables[zone] || tables.meadow;
  const row = pick(table);
  const bonus = Math.min(2, guardianCount());
  const lvl = clamp(randInt(row[1], row[2]) + Math.floor(Math.random() * (bonus + 1)), 2, 13);
  let id = row[0];
  const base = SPECIES[id];
  if (zone !== 'meadow' && base.evolveTo && lvl >= base.evolveLvl && Math.random() < 0.45) id = base.evolveTo;
  return createCreature(id, lvl);
}
function beginBattle(kind, enemy, theme, guardianId) {
  clearBattleTimers();
  closeBattleSub(true);
  clearTimeout(toastTimer);
  $('toast').classList.remove('show');
  mode = 'battle';
  clearKeys();
  setPlayingChrome(false);
  $('modal').classList.add('hidden');
  $('endingOverlay').classList.add('hidden');
  $('titleOverlay').classList.add('hidden');
  battle = {
    token: ++battleSeq,
    kind, guardianId: guardianId || null,
    enemy, enemyMax: maxHpOf(enemy),
    theme: theme || 'meadow',
    busy: false, ended: false, captured: false,
    fx: {}, timers: [], queue: [], forced: false, subOpen: false, escapeTries: 0
  };
  $('battleResult').classList.add('hidden');
  $('battleResult').innerHTML = '';
  $('battle').classList.remove('hidden');
  renderBattleUi();
  sizeBattleCanvas();
  drawBattle(performance.now());
}
function startWildBattle(zone) {
  if (mode !== 'world' || !state) return;
  const enemy = buildWildEnemy(zone);
  beginBattle('wild', enemy, zone, null);
  logBattle(`¡Un ${sp(enemy).name} salvaje apareció! (Nv. ${enemy.lvl})`);
}
function startGuardianBattle(id) {
  const def = GUARDIAN_DEFS[id];
  if (!def || mode !== 'world' || !state) return;
  const enemy = createCreature(def.creature, def.lvl);
  beginBattle('guardian', enemy, id, id);
  logBattle(`${def.full} te desafía: «${def.intro}»`);
}

function renderBattleUi() {
  if (!battle) return;
  const active = activeCreature();
  if (!active) return;
  const enemy = battle.enemy, eSpr = sp(enemy), aSpr = sp(active);
  const eMax = battle.enemyMax, aMax = maxHpOf(active);
  const ePct = pct(enemy.hp, eMax), aPct = pct(active.hp, aMax);

  $('enemyName').textContent = eSpr.name;
  $('enemyLvl').textContent = `Nv. ${enemy.lvl}`;
  $('enemyHp').style.width = ePct + '%';
  $('enemyHpTrack').className = 'hpTrack' + (ePct > 50 ? '' : ePct > 22 ? ' mid' : ' low');
  $('enemyHpText').textContent = `${enemy.hp}/${eMax} PS`;
  $('enemyType').innerHTML = badgesFor(enemy);

  $('playerName').textContent = aSpr.name;
  $('playerLvl').textContent = `Nv. ${active.lvl}`;
  $('playerHp').style.width = aPct + '%';
  $('playerHpTrack').className = 'hpTrack' + (aPct > 50 ? '' : aPct > 22 ? ' mid' : ' low');
  $('playerHpText').textContent = `${active.hp}/${aMax} PS`;
  $('playerType').innerHTML = badgesFor(active);

  const locked = battle.busy || battle.ended || active.hp <= 0 || enemy.hp <= 0;
  const grid = $('attackGrid');
  grid.innerHTML = aSpr.moves.map((mid, idx) => {
    const mv = MOVES[mid];
    if (!mv) return '';
    const mult = typeMult(mv.type, eSpr.type);
    const hint = mult > 1 ? '<em>Fuerte</em>' : mult < 1 ? '<em style="background:#8a4a35">Débil</em>' : '';
    return `<button type="button" class="attackBtn ${moveButtonClass(mv)}" data-move="${mid}" ${locked ? 'disabled' : ''}>
      <span class="mvName"><span>${esc(mv.name)}</span>${hint}</span>
      <span class="mvMeta"><span class="typeBadge ${mv.type}">${TYPE_NAMES[mv.type]}</span><span class="power">Poder ${mv.power}</span><span>${idx + 1}</span></span>
    </button>`;
  }).join('');
  grid.querySelectorAll('.attackBtn').forEach(btn => {
    btn.onclick = () => { if (!battle || battle.busy || battle.ended) return; playerUseMove(btn.dataset.move); };
  });

  const seedN = state.items.seed || 0, potionN = state.items.potion || 0;
  $('seedCount').textContent = seedN;
  $('potionCount').textContent = potionN;
  $('seedBtn').disabled = locked || seedN <= 0 || battle.kind === 'guardian' || state.team.length >= MAX_TEAM;
  $('potionBtn').disabled = locked || potionN <= 0 || active.hp >= aMax;
  $('switchBtn').disabled = locked || state.team.length <= 1 || state.team.filter((c, i) => i > 0 && c.hp > 0).length === 0;
  $('fleeBtn').disabled = locked || battle.kind === 'guardian';
}

function closeBattleSub(silent) {
  const sub = $('battleSub');
  if (!sub) return;
  sub.classList.add('hidden');
  sub.innerHTML = '';
  if (battle) battle.subOpen = false;
  if (!silent && battle) renderBattleUi();
}
function openBattleSub(kind, forced) {
  if (!battle) return;
  const sub = $('battleSub');
  battle.subOpen = true;
  battle.forced = !!forced;
  if (kind === 'switch') {
    const rows = state.team.map((c, i) => {
      if (i === 0) return '';
      const s = sp(c), max = maxHpOf(c), hpPct = pct(c.hp, max);
      const can = c.hp > 0 && !battle.ended;
      return `<button type="button" class="switchBtn" data-idx="${i}" ${can ? '' : 'disabled'}>
        <canvas width="34" height="34" data-sprite="${s.sprite}" aria-hidden="true"></canvas>
        <span><b>${esc(s.name)} · Nv. ${c.lvl}</b><small>${c.hp}/${max} PS · ${TYPE_NAMES[s.type]}${c.hp <= 0 ? ' · Debilitada' : ''}</small></span>
      </button>`;
    }).join('');
    sub.innerHTML = `<div class="subHead"><span>${forced ? '¡Tu criatura se debilitó! Elige la siguiente:' : '¿A quién envías al combate?'}</span>
      ${forced ? '' : '<button type="button" class="btn small secondary" data-sub="cancel">Cancelar</button>'}</div>
      <div class="subGrid">${rows || '<div class="menuFoot">No hay más criaturas disponibles.</div>'}</div>`;
    sub.querySelectorAll('canvas[data-sprite]').forEach(cv => paintMini(cv, cv.dataset.sprite, '#e3e9d3'));
    sub.querySelectorAll('.switchBtn').forEach(btn => {
      btn.onclick = () => {
        if (!battle || battle.busy || battle.ended) return;
        chooseSwitch(Number(btn.dataset.idx), !!battle.forced);
      };
    });
    const cancel = sub.querySelector('[data-sub="cancel"]');
    if (cancel) cancel.onclick = () => closeBattleSub();
  } else {
    sub.innerHTML = '';
  }
  sub.classList.remove('hidden');
}

/* ---------- acciones del jugador ---------- */
function calcDamage(attacker, defender, move) {
  const base = ((2 * attacker.lvl / 5 + 2) * move.power * atkOf(attacker) / Math.max(1, defOf(defender))) / 7 + 2;
  const mult = typeMult(move.type, sp(defender).type);
  const stab = move.type === sp(attacker).type ? 1.15 : 1;
  const roll = randRange(0.86, 1.0);
  return { dmg: Math.max(1, Math.floor(base * mult * stab * roll)), mult };
}
function chooseEnemyMove(enemy, target) {
  const moves = sp(enemy).moves;
  if (!moves || !moves.length) return 'placaje';
  if (Math.random() < 0.35) return pick(moves);
  let best = moves[0], bestScore = -1;
  for (const mid of moves) {
    const mv = MOVES[mid];
    if (!mv) continue;
    const score = mv.power * typeMult(mv.type, sp(target).type) * (mv.type === sp(enemy).type ? 1.12 : 1) + Math.random() * 3;
    if (score > bestScore) { bestScore = score; best = mid; }
  }
  return best;
}
function playerUseMove(moveId) {
  if (!battle || battle.busy || battle.ended || mode !== 'battle') return;
  const active = activeCreature();
  if (!active || active.hp <= 0) return;
  closeBattleSub(true);
  battle.busy = true;
  renderBattleUi();
  const enemyMove = chooseEnemyMove(battle.enemy, active);
  const playerFirst = speedOf(active) >= speedOf(battle.enemy) || (speedOf(active) === speedOf(battle.enemy) && Math.random() < 0.5);
  const pAction = { side: 'player', move: moveId };
  const eAction = { side: 'enemy', move: enemyMove };
  battle.queue = playerFirst ? [pAction, eAction] : [eAction, pAction];
  bLater(runNextAction, 80);
}
function runNextAction() {
  if (!battle || battle.ended) return;
  const active = activeCreature();
  if (!active) return;
  if (battle.enemy.hp <= 0) { handleEnemyDefeated(); return; }
  if (active.hp <= 0) { handlePlayerFainted(); return; }
  const act = battle.queue.shift();
  if (!act) { endTurn(); return; }
  if (act.side === 'player') {
    if (active.hp <= 0) { runNextAction(); return; }
    executeMove('player', active, battle.enemy, act.move);
  } else {
    if (battle.enemy.hp <= 0) { runNextAction(); return; }
    executeMove('enemy', battle.enemy, active, act.move);
  }
}
function executeMove(side, attacker, defender, moveId) {
  if (!battle || battle.ended) return;
  const mv = MOVES[moveId] || MOVES.placaje;
  battle.fx[side === 'player' ? 'playerAttack' : 'enemyAttack'] = performance.now();
  logBattle(`${sp(attacker).name} usó ${mv.name}!`);
  bLater(() => resolveMoveHit(side, attacker, defender, mv), 330);
}
function resolveMoveHit(side, attacker, defender, mv) {
  if (!battle || battle.ended) return;
  if (Math.random() * 100 > mv.acc) {
    logBattle(`¡${sp(attacker).name} falló el ataque!`);
    bLater(runNextAction, 620);
    return;
  }
  const result = calcDamage(attacker, defender, mv);
  defender.hp = Math.max(0, defender.hp - result.dmg);
  battle.fx[side === 'player' ? 'enemyHit' : 'playerHit'] = performance.now();
  let msg = `¡${result.dmg} de daño a ${sp(defender).name}!`;
  if (result.mult > 1) msg += ' ¡Es muy eficaz!';
  else if (result.mult < 1) msg += ' No es muy eficaz...';
  if (mv.drain && result.dmg > 0 && attacker.hp > 0) {
    const max = maxHpOf(attacker);
    const before = attacker.hp;
    attacker.hp = Math.min(max, attacker.hp + Math.max(1, Math.round(result.dmg * mv.drain)));
    if (attacker.hp > before) msg += ` ${sp(attacker).name} recuperó ${attacker.hp - before} PS.`;
  }
  logBattle(msg);
  renderBattleUi();
  bLater(runNextAction, 720);
}
function endTurn() {
  if (!battle || battle.ended) return;
  const active = activeCreature();
  if (!active) return;
  battle.queue = [];
  battle.busy = false;
  renderBattleUi();
  logBattle(`¿Qué hará ${sp(active).name}?`);
}
function handlePlayerFainted() {
  if (!battle || battle.ended) return;
  const active = activeCreature();
  if (!active) return;
  battle.queue = [];
  battle.busy = false;
  renderBattleUi();
  if (aliveCount() > 0) {
    logBattle(`¡${sp(active).name} se debilitó! Elige otra criatura.`);
    openBattleSub('switch', true);
  } else {
    battle.busy = true;
    renderBattleUi();
    logBattle(`¡${sp(active).name} se debilitó! No te quedan criaturas en pie.`);
    bLater(showDefeat, 900);
  }
}
function chooseSwitch(idx, forced) {
  if (!battle || battle.ended || battle.busy) return;
  const chosen = state.team[idx];
  if (!chosen || chosen.hp <= 0) return;
  closeBattleSub(true);
  state.team.splice(idx, 1);
  state.team.unshift(chosen);
  battle.busy = true;
  logBattle(`¡Adelante, ${sp(chosen).name}!`);
  renderBattleUi();
  if (forced) {
    bLater(() => { if (!battle || battle.ended) return; battle.busy = false; endTurn(); }, 560);
  } else {
    battle.queue = [{ side: 'enemy', move: chooseEnemyMove(battle.enemy, chosen) }];
    bLater(runNextAction, 520);
  }
}
function useSeedBattle() {
  if (!battle || battle.busy || battle.ended) return;
  if (battle.kind === 'guardian') { logBattle('¡No puedes capturar a un guardián del valle!'); return; }
  if ((state.items.seed || 0) <= 0) { logBattle('No te quedan semillas mágicas.'); return; }
  if (state.team.length >= MAX_TEAM) { logBattle('Tu equipo está completo (4/4).'); showToast('Equipo completo: no puedes capturar más criaturas'); return; }
  if (battle.enemy.hp <= 0) return;
  const active = activeCreature();
  if (!active || active.hp <= 0) return;
  closeBattleSub(true);
  state.items.seed--;
  battle.busy = true;
  battle.fx.seed = performance.now();
  renderBattleUi();
  logBattle('Lanzaste una semilla mágica...');
  bLater(resolveSeedThrow, 720);
}
function resolveSeedThrow() {
  if (!battle || battle.ended) return;
  const active = activeCreature();
  if (!active) return;
  const enemy = battle.enemy;
  const rate = clamp(0.12 + (1 - enemy.hp / battle.enemyMax) * 0.86, 0.05, 0.97);
  if (Math.random() < rate) {
    state.team.push({ id: enemy.id, lvl: enemy.lvl, xp: 0, hp: Math.max(1, enemy.hp) });
    battle.captured = true;
    battle.ended = true;
    battle.busy = true;
    saveGame(true);
    renderBattleUi();
    logBattle(`¡${sp(enemy).name} fue capturada!`);
    showBattleResult({
      title: '¡Captura exitosa!',
      lines: [`${sp(enemy).name} (Nv. ${enemy.lvl}) se unió a tu equipo.`, `Equipo: ${state.team.length}/${MAX_TEAM}.`],
      btnLabel: 'Continuar',
      onContinue: () => leaveBattle()
    });
  } else {
    logBattle(`¡${sp(enemy).name} rompió la semilla y se liberó!`);
    renderBattleUi();
    battle.queue = [{ side: 'enemy', move: chooseEnemyMove(enemy, active) }];
    bLater(runNextAction, 680);
  }
}
function usePotionBattle() {
  if (!battle || battle.busy || battle.ended) return;
  const active = activeCreature();
  if (!active || active.hp <= 0) return;
  if ((state.items.potion || 0) <= 0) { logBattle('No te quedan pociones.'); return; }
  const max = maxHpOf(active);
  if (active.hp >= max) { logBattle(`${sp(active).name} ya tiene los PS al máximo.`); return; }
  closeBattleSub(true);
  state.items.potion--;
  const before = active.hp;
  active.hp = Math.min(max, active.hp + 30);
  battle.busy = true;
  renderBattleUi();
  logBattle(`${sp(active).name} usó una Poción y recuperó ${active.hp - before} PS.`);
  battle.queue = [{ side: 'enemy', move: chooseEnemyMove(battle.enemy, active) }];
  bLater(runNextAction, 560);
}
function tryFlee() {
  if (!battle || battle.busy || battle.ended) return;
  if (battle.kind === 'guardian') { logBattle('No puedes huir del desafío de un guardián.'); return; }
  closeBattleSub(true);
  battle.busy = true;
  renderBattleUi();
  const chance = Math.min(0.9, 0.55 + battle.escapeTries * 0.15);
  battle.escapeTries++;
  if (Math.random() < chance) {
    logBattle('¡Escapaste del combate!');
    bLater(() => {
      if (!battle || battle.ended) return;
      battle.ended = true;
      showBattleResult({
        title: '¡Escapaste!',
        lines: ['Huiste a salvo del encuentro salvaje.'],
        btnLabel: 'Volver al valle',
        onContinue: () => leaveBattle()
      });
    }, 520);
  } else {
    const active = activeCreature();
    if (!active) return;
    logBattle('¡No pudiste escapar!');
    renderBattleUi();
    battle.queue = [{ side: 'enemy', move: chooseEnemyMove(battle.enemy, active) }];
    bLater(runNextAction, 650);
  }
}

/* ---------- recompensas, resultados y final ---------- */
function grantExperience(c, amount, lines) {
  if (!c) return;
  lines.push(`${sp(c).name} ganó ${amount} EXP.`);
  c.xp = Math.max(0, c.xp + amount);
  let guard = 0;
  while (c.lvl < MAX_LEVEL && c.xp >= xpNeed(c.lvl) && guard++ < 60) {
    c.xp -= xpNeed(c.lvl);
    const beforeName = sp(c).name;
    const beforeMax = maxHpOf(c);
    c.lvl++;
    const grownMax = maxHpOf(c);
    c.hp = Math.min(grownMax, c.hp + Math.max(1, grownMax - beforeMax));
    lines.push(`¡${beforeName} subió al Nv. ${c.lvl}!`);
    const s = sp(c);
    if (s.evolveTo && c.lvl >= s.evolveLvl) {
      const oldMax = maxHpOf(c);
      const oldName = sp(c).name;
      c.id = s.evolveTo;
      const newMax = maxHpOf(c);
      c.hp = Math.min(newMax, c.hp + Math.max(1, newMax - oldMax));
      lines.push(`¡${oldName} evolucionó a ${sp(c).name}!`);
    }
  }
  if (c.lvl >= MAX_LEVEL) c.xp = Math.min(c.xp, xpNeed(c.lvl));
}
function handleEnemyDefeated() {
  if (!battle || battle.ended) return;
  battle.ended = true;
  battle.busy = true;
  battle.queue = [];
  const enemy = battle.enemy;
  logBattle(`¡${sp(enemy).name} enemigo derrotado!`);
  renderBattleUi();
  let gainXp = 0, coins = 0;
  if (battle.kind === 'guardian') {
    const def = GUARDIAN_DEFS[battle.guardianId];
    if (def) { gainXp = def.rewardXp; coins = def.rewardCoins; state.guardians[battle.guardianId] = true; }
  } else {
    gainXp = 16 + enemy.lvl * 7;
    coins = 4 + enemy.lvl + randInt(0, 3);
  }
  bLater(() => {
    if (!battle) return;
    const lines = [`¡${sp(enemy).name} fue derrotado!`];
    const lead = activeCreature();
    if (lead && lead.hp > 0) grantExperience(lead, gainXp, lines);
    if (coins > 0) {
      state.coins = clamp(state.coins + coins, 0, 9999);
      lines.push(`Obtuviste ${coins} monedas.`);
    }
    const wasGuardian = battle.kind === 'guardian';
    let endingPending = false;
    if (wasGuardian) {
      lines.push(`Guardianes del valle: ${guardianCount()}/3.`);
      if (guardianCount() >= 3 && !state.flags.won) {
        state.flags.won = true;
        endingPending = true;
      }
    } else if (state.team.length < MAX_TEAM) {
      lines.push('Consejo: debilita criaturas salvajes y lanza una semilla para capturarlas.');
    }
    saveGame(true);
    renderBattleUi();
    showBattleResult({
      title: wasGuardian ? '¡Guardián vencido!' : '¡Victoria!',
      lines,
      btnLabel: endingPending ? 'Ver el final' : 'Continuar',
      onContinue: () => {
        leaveBattle();
        if (endingPending) showEnding();
      }
    });
  }, 640);
}
function showBattleResult(opts) {
  const box = $('battleResult');
  box.innerHTML = `<div class="resultCard">
    <h3>${esc(opts.title)}</h3>
    <div class="resultLines">${(opts.lines || []).map(l => `<div>${esc(l)}</div>`).join('')}</div>
    <button type="button" class="btn primary" id="resultContinueBtn">${esc(opts.btnLabel || 'Continuar')}</button>
  </div>`;
  box.classList.remove('hidden');
  const btn = $('resultContinueBtn');
  if (btn) btn.onclick = () => { if (typeof opts.onContinue === 'function') opts.onContinue(); };
}
function showDefeat() {
  if (!battle) return;
  battle.ended = true;
  battle.busy = true;
  renderBattleUi();
  showBattleResult({
    title: 'Te has debilitado',
    lines: ['Tus criaturas necesitan descansar.', 'Lía curará a tu equipo en la aldea.'],
    btnLabel: 'Volver a la aldea',
    onContinue: () => {
      if (state) {
        healTeam();
        state.player.x = START_X;
        state.player.y = START_Y;
        state.player.dir = 'down';
        saveGame(true);
      }
      leaveBattle();
      showToast('Lía curó a tu equipo. ¡Ánimo!', 3000);
    }
  });
}
function leaveBattle() {
  clearBattleTimers();
  closeBattleSub(true);
  battle = null;
  $('battleResult').classList.add('hidden');
  $('battleResult').innerHTML = '';
  $('battle').classList.add('hidden');
  mode = 'world';
  setPlayingChrome(true);
  clearKeys();
  promptCache = '';
  if (state) saveGame(true);
  updateHud();
  updatePrompt();
  drawWorld();
}
function showEnding() {
  if (!state) return;
  clearKeys();
  setPlayingChrome(false);
  mode = 'ending';
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  const timeStr = `${mins}:${String(secs).padStart(2, '0')}`;
  $('endingText').innerHTML = `<p>Los tres guardianes del valle han sido vencidos. La calma vuelve a la Caverna Ámbar, al Bosque Susurro y al Lago Espejo.</p>
    <div class="endingStats">
      <div><b>${guardianCount()}/3</b>Guardianes</div>
      <div><b>${state.team.length}</b>Criaturas</div>
      <div><b>${timeStr}</b>Exploración</div>
    </div>
    <p>Tu equipo y tú habéis demostrado que el valle puede confiar en vosotros. Aún puedes seguir explorando, capturar más criaturas y completar tu equipo.</p>`;
  $('endingOverlay').classList.remove('hidden');
}

/* ============================================================
   BUCLE PRINCIPAL E INICIO
   ============================================================ */
let lastFrameTime = 0;
function gameLoop(now) {
  requestAnimationFrame(gameLoop);
  if (!lastFrameTime) lastFrameTime = now;
  const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  mapTime = now / 1000;
  if (mode === 'world') {
    if (state) updateWorld(dt);
    drawWorld();
  } else if (mode === 'battle') {
    drawBattle(now);
  } else {
    drawWorld();
  }
}
function initGame() {
  buildSprites();
  buildWorld();
  onResize();
  setupInput();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
  state = createState('sprig');
  showTitle();
  requestAnimationFrame(gameLoop);
}
initGame();

})();
