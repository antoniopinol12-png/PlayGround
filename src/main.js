import '@fontsource/lilita-one/400.css';
import '@fontsource-variable/fredoka/index.css';
import './styles.css';
import * as THREE from 'three';
import {
  createArena,
  stepArena,
  DIFFICULTIES,
  GAME_TIME,
  COUNTDOWN_TIME,
  GRID,
} from './simulation.js';
import { ArenaView, ARENA_Y } from './arenaScene.js';
import { CHARACTERS, CHARACTER_BY_ID, avatarSvg } from './characters.js';
import { SoundEngine } from './audio.js';

// Visual layout: player 0 is always the human. On screen the four cells are
// CPU1 (top-left), CPU2 (top-right), human (bottom-left), CPU3 (bottom-right).
const CELL_ORDER = [1, 2, 0, 3];
const TOTAL_TILES = GRID * GRID;

const DIFF_DESCRIPTIONS = {
  easy: 'CPU despistada: pasea sin rumbo, se para a mirar las nubes y casi nunca salta.',
  medium: 'CPU despierta: persigue casillas, pero se distrae y falla algún salto.',
  hard: 'CPU feroz: va a por todas, esquiva casi siempre y no perdona un descuido.',
};

const SOUND_ON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.4v13.2L7.2 14.5H4z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M15.2 8.6a4.8 4.8 0 010 6.8M18 6a8.4 8.4 0 010 12" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>`;
const SOUND_OFF_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.4v13.2L7.2 14.5H4z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M15.5 9.2l5 5.6M20.5 9.2l-5 5.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
const STAR_MEDAL_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="#fff9ea" stroke="#17235c" stroke-width="4"/><path d="M32 9l7 14.6 16 2.1-11.7 11.2 2.9 15.9L32 45 17.8 52.8l2.9-15.9L9 25.7l16-2.1z" fill="#ffd43b" stroke="#17235c" stroke-width="3.5" stroke-linejoin="round"/><circle cx="26" cy="30" r="2.1" fill="#17235c"/><circle cx="38" cy="30" r="2.1" fill="#17235c"/><path d="M27 36.5q5 3.8 10 0" fill="none" stroke="#17235c" stroke-width="2.4" stroke-linecap="round"/></svg>`;

function safeGet(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

function makeSims(difficulty) {
  return [0, 1, 2, 3].map((i) => createArena(i, difficulty, i === 0));
}

const state = {
  phase: 'menu',
  selectedChar: CHARACTER_BY_ID[safeGet('marcos-locos-char', 'toby')] ? safeGet('marcos-locos-char', 'toby') : 'toby',
  difficulty: DIFFICULTIES[safeGet('marcos-locos-diff', 'medium')] ? safeGet('marcos-locos-diff', 'medium') : 'medium',
  assignments: ['toby', 'lumi', 'blu', 'nori'],
  assignedKey: '',
  sims: [],
  timeLeft: GAME_TIME,
  countdown: COUNTDOWN_TIME,
  lastCount: null,
  goTimer: 0,
  clock: 0,
  startDelay: 0,
  result: null,
  focusTimer: 0,
};

const sound = new SoundEngine();

let renderer;
let scene;
const cameras = [];
const views = [];
let hudCells = [];
let cellRects = [];
let countdownEl;
let timerEl;
let timerValueEl;
let menuEl;
let menuPanel;
let winnerEl;
let winnerCard;
let winnerTitleEl;
let winnerSubtitleEl;
let winnerReasonEl;
let winnerEyebrowEl;
let winnerAvatarEl;
let rankingEl;
let replayBtn;
let menuBtn;
let playBtn;
let soundBtnMenu;
let joystickEl;
let joystickKnobEl;
let jumpBtnEl;
let charGridEl;
let diffRowEl;
let diffDescEl;
let charButtons = new Map();
let diffButtons = new Map();

// Human input state.
const keys = new Set();
const touch = { active: false, pointerId: null, x: 0, z: 0 };
let jumpRequested = false;

// Tiny DOM helpers.
const $ = (sel, root = document) => root.querySelector(sel);

// ---------------------------------------------------------------------------
// Sky & clouds
// ---------------------------------------------------------------------------
function buildSky() {
  const sky = $('#sky');
  const layouts = [
    [
      [-9, 9, 1.0, 0.95, 16, -2],
      [62, 8, 0.68, 0.86, 13, -5],
      [22, 25, 0.42, 0.6, 19, -8],
      [65, 77, 0.8, 0.42, 15, -3],
      [-16, 86, 0.55, 0.36, 17, -7],
    ],
    [
      [59, 11, 0.94, 0.94, 15, -4],
      [-11, 7, 0.62, 0.84, 14, -1],
      [45, 24, 0.38, 0.58, 18, -6],
      [-12, 78, 0.76, 0.42, 16, -5],
      [62, 88, 0.52, 0.34, 18, -2],
    ],
    [
      [-8, 11, 0.86, 0.94, 14, -6],
      [64, 7, 0.62, 0.86, 15, -2],
      [16, 22, 0.46, 0.62, 17, -4],
      [66, 79, 0.72, 0.42, 14, -8],
      [-14, 87, 0.5, 0.35, 19, -1],
    ],
    [
      [55, 9, 1.0, 0.95, 16, -3],
      [-10, 10, 0.68, 0.86, 13, -7],
      [38, 22, 0.42, 0.6, 18, -2],
      [-13, 81, 0.8, 0.42, 17, -5],
      [63, 87, 0.56, 0.36, 15, -9],
    ],
  ];
  for (let c = 0; c < 4; c++) {
    const cell = document.createElement('div');
    cell.className = 'sky-cell';
    for (const [x, y, s, o, dur, delay] of layouts[c]) {
      const cloud = document.createElement('div');
      cloud.className = 'cloud';
      cloud.style.setProperty('--x', `${x}%`);
      cloud.style.setProperty('--y', `${y}%`);
      cloud.style.setProperty('--s', s);
      cloud.style.setProperty('--o', o);
      cloud.style.setProperty('--dur', `${dur}s`);
      cloud.style.setProperty('--delay', `${delay}s`);
      cloud.innerHTML = '<span class="puff"></span>';
      cell.appendChild(cloud);
    }
    sky.appendChild(cell);
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
function buildHud() {
  const grid = $('#hud-grid');
  grid.innerHTML = '';
  hudCells = new Array(4);
  for (const p of CELL_ORDER) {
    const meta = CHARACTER_BY_ID[state.assignments[p]];
    const cell = document.createElement('div');
    cell.className = `hud-cell${p === 0 ? ' is-human' : ''}`;
    cell.dataset.player = String(p);
    cell.innerHTML = `
      <div class="cell-top">
        <div class="name-badge">
          <span class="badge-avatar">${avatarSvg(meta.id, 36)}</span>
          <span class="badge-name">${p === 0 ? 'TÚ' : `CPU ${p}`}</span>
          <span class="badge-char">${meta.name}</span>
        </div>
        <div class="counter" aria-label="Casillas destapadas"><span class="counter-num">0</span><span class="counter-slash">/${TOTAL_TILES}</span></div>
      </div>
      <div class="cell-stun">¡ATURDIDO!</div>
      ${
        p === 0
          ? `<div class="touch-controls">
              <div class="joystick" id="joystick" role="group" aria-label="Joystick de movimiento"><div class="joystick-knob" id="joystickKnob"></div></div>
              <button class="jump-btn" id="jumpBtn" type="button" aria-label="Saltar">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M6.5 11.2L12 5.6l5.5 5.6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                <span>SALTO</span>
              </button>
            </div>`
          : ''
      }
    `;
    grid.appendChild(cell);
    hudCells[p] = {
      root: cell,
      badgeAvatar: $('.badge-avatar', cell),
      badgeChar: $('.badge-char', cell),
      counter: $('.counter', cell),
      counterNum: $('.counter-num', cell),
      stun: $('.cell-stun', cell),
    };
  }
  joystickEl = $('#joystick');
  joystickKnobEl = $('#joystickKnob');
  jumpBtnEl = $('#jumpBtn');
  bindTouchControls();
}

function updateHudCharacters(ids) {
  for (let p = 0; p < 4; p++) {
    const cell = hudCells[p];
    const meta = CHARACTER_BY_ID[ids[p]];
    if (!cell || !meta) continue;
    cell.root.style.setProperty('--char-color', meta.color);
    cell.root.style.setProperty('--char-text', meta.textOn);
    cell.badgeAvatar.innerHTML = avatarSvg(meta.id, 36);
    cell.badgeChar.textContent = meta.name;
  }
}

function resetHud() {
  for (let p = 0; p < 4; p++) {
    const cell = hudCells[p];
    if (!cell) continue;
    cell.counterNum.textContent = '0';
    cell.counter.classList.remove('pop', 'is-complete');
    cell.stun.classList.remove('show');
  }
  if (timerEl) timerEl.classList.remove('is-urgent');
  if (timerValueEl) timerValueEl.textContent = String(GAME_TIME);
}

function updateCounter(p, count, pop = true) {
  const cell = hudCells[p];
  if (!cell) return;
  cell.counterNum.textContent = String(count);
  cell.counter.classList.toggle('is-complete', count >= TOTAL_TILES);
  if (pop) {
    cell.counter.classList.remove('pop');
    void cell.counter.offsetWidth;
    cell.counter.classList.add('pop');
  }
}

function updateTimerHud() {
  const shown = Math.max(0, Math.ceil(state.timeLeft));
  timerValueEl.textContent = String(shown);
  timerEl.classList.toggle('is-urgent', state.phase === 'playing' && state.timeLeft <= 5);
}

function showCountdown(text, isGo = false) {
  countdownEl.textContent = text;
  countdownEl.classList.remove('show', 'go');
  void countdownEl.offsetWidth;
  if (isGo) countdownEl.classList.add('go');
  countdownEl.classList.add('show');
}

function hideCountdown() {
  countdownEl.classList.remove('show', 'go');
  countdownEl.textContent = '';
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------
function buildMenu() {
  charGridEl = $('#charGrid');
  diffRowEl = $('#diffRow');
  diffDescEl = $('#diffDesc');
  charGridEl.innerHTML = '';
  for (const c of CHARACTERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'char-card';
    btn.dataset.char = c.id;
    btn.setAttribute('role', 'radio');
    btn.style.setProperty('--c', c.color);
    btn.style.setProperty('--c-light', c.light);
    btn.style.setProperty('--c-text', c.textOn);
    btn.innerHTML = `
      <span class="char-face">${avatarSvg(c.id, 64)}</span>
      <span class="char-name">${c.name}</span>
      <span class="char-role">${c.species}</span>
      <span class="char-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.4 4.4L19 7.2" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
    `;
    btn.addEventListener('click', () => selectCharacter(c.id));
    charGridEl.appendChild(btn);
    charButtons.set(c.id, btn);
  }

  diffRowEl.innerHTML = '';
  const levels = { easy: 1, medium: 2, hard: 3 };
  for (const key of ['easy', 'medium', 'hard']) {
    const d = DIFFICULTIES[key];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'diff-btn';
    btn.dataset.diff = key;
    btn.dataset.level = String(levels[key]);
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-label', `Dificultad ${d.label}`);
    btn.innerHTML = `<span>${d.label}</span><span class="pips" aria-hidden="true"><i></i><i></i><i></i></span>`;
    btn.addEventListener('click', () => selectDifficulty(key));
    diffRowEl.appendChild(btn);
    diffButtons.set(key, btn);
  }
  syncMenuSelection();
}

function syncMenuSelection() {
  for (const [id, btn] of charButtons) {
    const selected = id === state.selectedChar;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-checked', String(selected));
  }
  const levels = { easy: 1, medium: 2, hard: 3 };
  for (const [key, btn] of diffButtons) {
    const selected = key === state.difficulty;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-checked', String(selected));
    [...btn.querySelectorAll('.pips i')].forEach((pip, i) => pip.classList.toggle('on', i < levels[key]));
  }
  diffDescEl.textContent = DIFF_DESCRIPTIONS[state.difficulty];
}

function getAssignments() {
  const others = CHARACTERS.filter((c) => c.id !== state.selectedChar).map((c) => c.id);
  return [state.selectedChar, ...others];
}

function applyAssignments(force = false) {
  const ids = getAssignments();
  const key = ids.join(',');
  state.assignments = ids;
  if (!force && key === state.assignedKey) return;
  state.assignedKey = key;
  ids.forEach((id, i) => views[i].setCharacter(id));
  updateHudCharacters(ids);
}

function selectCharacter(id) {
  if (!CHARACTER_BY_ID[id] || state.phase !== 'menu') return;
  if (state.selectedChar === id) {
    sound.unlock();
    sound.select();
    return;
  }
  state.selectedChar = id;
  safeSet('marcos-locos-char', id);
  syncMenuSelection();
  applyAssignments();
  sound.unlock();
  sound.select();
}

function selectDifficulty(key) {
  if (!DIFFICULTIES[key] || state.phase !== 'menu') return;
  state.difficulty = key;
  safeSet('marcos-locos-diff', key);
  syncMenuSelection();
  sound.unlock();
  sound.select();
}

function updateSoundUI() {
  const icon = sound.muted ? SOUND_OFF_SVG : SOUND_ON_SVG;
  if (soundBtnMenu) {
    soundBtnMenu.innerHTML = icon;
    soundBtnMenu.setAttribute('aria-label', sound.muted ? 'Activar sonido' : 'Silenciar sonido');
    soundBtnMenu.setAttribute('aria-pressed', String(sound.muted));
    soundBtnMenu.title = sound.muted ? 'Activar sonido (M)' : 'Silenciar sonido (M)';
  }
}

function toggleSound() {
  sound.unlock();
  const muted = sound.toggle();
  updateSoundUI();
  if (!muted) sound.click();
}

// ---------------------------------------------------------------------------
// 3D scene
// ---------------------------------------------------------------------------
function initScene() {
  const canvas = $('#game');
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    showFatal('No se pudo iniciar el motor 3D de tu navegador. Prueba a activar la aceleración gráfica o usa otro navegador actualizado.');
    throw err;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xeaf6ff, 0xffc27a, 1.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff6e0, 2.1);
  sun.position.set(7, 12, 8);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9bd8ff, 0.55);
  rim.position.set(-8, 6, -6);
  scene.add(rim);

  for (let i = 0; i < 4; i++) {
    cameras.push(new THREE.PerspectiveCamera(38, 1, 0.1, 120));
    const view = new ArenaView(i);
    views.push(view);
    scene.add(view.group);
  }
}

function showFatal(message) {
  const el = $('#fatal');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('is-hidden');
}

const camTarget = new THREE.Vector3();

function placeCamera(camera, view, width, height) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const aspect = w / h;
  const portrait = aspect < 0.85;
  camera.fov = portrait ? 42 : 38;
  camera.aspect = aspect;
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const halfW = portrait ? 4.62 : 4.95;
  const halfH = portrait ? 3.6 : 3.75;
  const baseDist = portrait ? 11.2 : 13.3;
  const dist = Math.max(baseDist, halfW / (tanV * aspect), halfH / tanV);
  const dirY = portrait ? 0.9 : 0.73;
  const dirZ = portrait ? 0.44 : 0.685;
  const dl = Math.hypot(dirY, dirZ);
  camTarget.set(view.worldX, ARENA_Y + 0.02, view.worldZ + (portrait ? 0 : 0.06));
  camera.position.set(
    camTarget.x + view.shakeX,
    camTarget.y + (dirY / dl) * dist + view.shakeY,
    camTarget.z + (dirZ / dl) * dist,
  );
  camera.lookAt(camTarget.x + view.shakeX * 0.25, camTarget.y, camTarget.z);
  camera.updateProjectionMatrix();
}

function measureCells() {
  cellRects = [];
  for (let p = 0; p < 4; p++) {
    const el = hudCells[p]?.root;
    cellRects[p] = el ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0, bottom: 0, right: 0 };
  }
}

function handleResize() {
  if (!renderer) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  measureCells();
  resizeConfetti();
}

function renderFrame() {
  if (!renderer) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = renderer.getPixelRatio();
  renderer.setScissorTest(true);
  for (let p = 0; p < 4; p++) {
    const rect = cellRects[p];
    if (!rect || rect.width < 2 || rect.height < 2) continue;
    const vx = Math.round(rect.left * dpr);
    const vy = Math.round((h - rect.bottom) * dpr);
    const vw = Math.round(rect.width * dpr);
    const vh = Math.round(rect.height * dpr);
    renderer.setViewport(vx, vy, vw, vh);
    renderer.setScissor(vx, vy, vw, vh);
    placeCamera(cameras[p], views[p], rect.width, rect.height);
    renderer.render(scene, cameras[p]);
  }
  renderer.setScissorTest(false);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function bindTouchControls() {
  if (!joystickEl || !jumpBtnEl) return;
  const computeJoy = (e) => {
    const rect = joystickEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const travel = rect.width * 0.3;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    const dead = rect.width * 0.07;
    let nx = 0;
    let nz = 0;
    if (len > dead) {
      const mag = Math.min(1, len / travel);
      nx = (dx / len) * mag;
      nz = (dy / len) * mag;
    }
    touch.x = nx;
    touch.z = nz;
    joystickKnobEl.style.transform = `translate(-50%, -50%) translate(${nx * travel}px, ${nz * travel}px)`;
  };

  joystickEl.addEventListener('pointerdown', (e) => {
    if (state.phase !== 'playing') return;
    e.preventDefault();
    touch.active = true;
    touch.pointerId = e.pointerId;
    try {
      joystickEl.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    computeJoy(e);
  });
  joystickEl.addEventListener('pointermove', (e) => {
    if (!touch.active || e.pointerId !== touch.pointerId) return;
    e.preventDefault();
    computeJoy(e);
  });
  const endJoy = (e) => {
    if (touch.pointerId !== null && e.pointerId !== touch.pointerId) return;
    touch.active = false;
    touch.pointerId = null;
    touch.x = 0;
    touch.z = 0;
    joystickKnobEl.style.transform = 'translate(-50%, -50%)';
  };
  joystickEl.addEventListener('pointerup', endJoy);
  joystickEl.addEventListener('pointercancel', endJoy);
  joystickEl.addEventListener('lostpointercapture', endJoy);

  jumpBtnEl.addEventListener('pointerdown', (e) => {
    if (state.phase !== 'playing') return;
    e.preventDefault();
    jumpRequested = true;
    jumpBtnEl.classList.add('is-pressed');
    try {
      jumpBtnEl.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  });
  const endJump = () => jumpBtnEl.classList.remove('is-pressed');
  jumpBtnEl.addEventListener('pointerup', endJump);
  jumpBtnEl.addEventListener('pointercancel', endJump);
  jumpBtnEl.addEventListener('lostpointercapture', endJump);
  jumpBtnEl.addEventListener('contextmenu', (e) => e.preventDefault());
}

function resetInput() {
  keys.clear();
  jumpRequested = false;
  touch.active = false;
  touch.pointerId = null;
  touch.x = 0;
  touch.z = 0;
  if (joystickKnobEl) joystickKnobEl.style.transform = 'translate(-50%, -50%)';
  if (jumpBtnEl) jumpBtnEl.classList.remove('is-pressed');
}

function getHumanInput() {
  let x = 0;
  let z = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;
  if (x !== 0 || z !== 0) {
    const len = Math.hypot(x, z);
    x /= len;
    z /= len;
  }
  if (touch.active) {
    x = touch.x;
    z = touch.z;
  }
  const jump = jumpRequested;
  jumpRequested = false;
  return { x, z, jump };
}

function bindGlobalInput() {
  const gameCodes = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  ]);
  window.addEventListener('keydown', (e) => {
    const activeGame = state.phase === 'playing' || state.phase === 'countdown';
    if (activeGame && gameCodes.has(e.code)) {
      e.preventDefault();
      keys.add(e.code);
      if (e.code === 'Space' && state.phase === 'playing' && !e.repeat) jumpRequested = true;
      return;
    }
    if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      toggleSound();
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });
  window.addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetInput();
    lastFrame = performance.now();
  });

  let touchDetected = false;
  const detectTouch = (e) => {
    if (touchDetected) return;
    if (e.type === 'touchstart' || e.pointerType === 'touch') {
      touchDetected = true;
      document.body.classList.add('is-touch');
    }
  };
  window.addEventListener('touchstart', detectTouch, { passive: true });
  window.addEventListener('pointerdown', detectTouch, { passive: true });
  if (
    window.matchMedia('(hover: none), (pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && window.matchMedia('(hover: hover) and (pointer: fine)').matches === false)
  ) {
    document.body.classList.add('is-touch');
  }
}

// ---------------------------------------------------------------------------
// Confetti (2D canvas, drawn behind the winner card)
// ---------------------------------------------------------------------------
const confetti = {
  canvas: null,
  ctx: null,
  particles: [],
  w: 0,
  h: 0,
  dpr: 1,
  active: false,
  colors: ['#ffd43b', '#ff5fa2', '#35b9ff', '#5ed15b', '#ff8a1f', '#ffffff', '#b48bff', '#ff5d5d'],
};

function spawnConfettiParticle(fromTop) {
  const w = confetti.w || 1;
  const h = confetti.h || 1;
  const shapes = ['rect', 'rect', 'rect', 'circle', 'tri'];
  return {
    x: Math.random() * w,
    y: fromTop ? -20 - Math.random() * h * 0.45 : -30 - Math.random() * 120,
    vx: (Math.random() - 0.5) * 130,
    vy: 130 + Math.random() * 190,
    w: 7 + Math.random() * 8,
    h: 10 + Math.random() * 10,
    color: confetti.colors[Math.floor(Math.random() * confetti.colors.length)],
    shape: shapes[Math.floor(Math.random() * shapes.length)],
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 9,
    sway: 20 + Math.random() * 55,
    phase: Math.random() * Math.PI * 2,
    spin: Math.random() * 5 + 3,
  };
}

function resizeConfetti() {
  const c = confetti.canvas;
  if (!c) return;
  confetti.w = window.innerWidth;
  confetti.h = window.innerHeight;
  confetti.dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.round(confetti.w * confetti.dpr);
  c.height = Math.round(confetti.h * confetti.dpr);
  confetti.ctx = c.getContext('2d');
}

function startConfetti() {
  const count = confetti.w < 620 ? 80 : 140;
  confetti.particles = [];
  for (let i = 0; i < count; i++) confetti.particles.push(spawnConfettiParticle(true));
  confetti.active = true;
}

function stopConfetti() {
  confetti.active = false;
  confetti.particles = [];
  if (confetti.ctx && confetti.canvas) {
    confetti.ctx.setTransform(1, 0, 0, 1, 0, 0);
    confetti.ctx.clearRect(0, 0, confetti.canvas.width, confetti.canvas.height);
  }
}

function drawConfettiShape(p) {
  const ctx = confetti.ctx;
  const cos = Math.cos(p.rot);
  const sin = Math.sin(p.rot);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.transform(cos, sin, -sin * 0.7, cos, 0, 0);
  ctx.fillStyle = p.color;
  if (p.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, p.w * 0.48, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.shape === 'tri') {
    ctx.beginPath();
    ctx.moveTo(0, -p.h * 0.65);
    ctx.lineTo(p.w * 0.7, p.h * 0.55);
    ctx.lineTo(-p.w * 0.7, p.h * 0.55);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
  }
  ctx.restore();
}

function updateConfetti(dt) {
  if (!confetti.active || !confetti.ctx) return;
  const ctx = confetti.ctx;
  const w = confetti.w;
  const h = confetti.h;
  ctx.setTransform(confetti.dpr, 0, 0, confetti.dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < confetti.particles.length; i++) {
    let p = confetti.particles[i];
    p.phase += dt * 3.2;
    p.vy = Math.min(430, p.vy + 210 * dt);
    p.x += (p.vx + Math.sin(p.phase) * p.sway * 0.6) * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    if (p.y > h + 34 || p.x < -50 || p.x > w + 50) {
      p = spawnConfettiParticle(false);
      confetti.particles[i] = p;
    }
    drawConfettiShape(p);
  }
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------
function setPhase(phase) {
  state.phase = phase;
  document.body.dataset.phase = phase;
}

function startGame() {
  clearTimeout(state.focusTimer);
  if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
  sound.unlock();
  stopConfetti();
  resetInput();
  menuEl.classList.add('is-hidden');
  menuEl.setAttribute('aria-hidden', 'true');
  winnerEl.classList.add('is-hidden');
  winnerEl.setAttribute('aria-hidden', 'true');
  hideCountdown();

  applyAssignments();
  state.sims = makeSims(state.difficulty);
  views.forEach((v) => v.reset());
  resetHud();
  state.timeLeft = GAME_TIME;
  state.countdown = COUNTDOWN_TIME + 0.24;
  state.lastCount = null;
  state.goTimer = 0;
  state.result = null;
  setPhase('countdown');
  updateTimerHud();
}

function goLive() {
  setPhase('playing');
  state.timeLeft = GAME_TIME;
  state.lastCount = 0;
  state.goTimer = 0.85;
  showCountdown('¡YA!', true);
  sound.go();
  updateTimerHud();
}

function handleEvents(playerIndex, events) {
  const sim = state.sims[playerIndex];
  const view = views[playerIndex];
  for (const e of events) {
    switch (e.type) {
      case 'reveal':
        view.triggerReveal(e.tile, sim);
        updateCounter(playerIndex, e.count, true);
        sound.reveal(playerIndex === 0, e.count);
        break;
      case 'jump':
        view.triggerJump();
        if (playerIndex === 0) sound.jump();
        break;
      case 'land':
        view.triggerLand();
        if (playerIndex === 0) sound.land();
        break;
      case 'bump':
        view.triggerBump(0.9);
        sound.bump();
        break;
      case 'stun':
        view.triggerStun(e.x, e.z);
        sound.stun(playerIndex === 0);
        break;
      default:
        break;
    }
  }
}

function endGame(reason) {
  if (state.phase !== 'playing') return;
  const sims = state.sims;
  let winners;
  if (reason === 'complete') {
    winners = sims.map((s, i) => (s.finished ? i : -1)).filter((i) => i >= 0);
    if (winners.length === 0) {
      const max = Math.max(...sims.map((s) => s.count));
      winners = sims.map((s, i) => (s.count === max ? i : -1)).filter((i) => i >= 0);
    }
  } else {
    const max = Math.max(...sims.map((s) => s.count));
    winners = sims.map((s, i) => (s.count === max ? i : -1)).filter((i) => i >= 0);
  }
  state.result = {
    reason,
    winners,
    counts: sims.map((s) => s.count),
    finished: sims.map((s) => s.finished),
    elapsed: sims.map((s) => s.elapsed),
    humanWon: winners.includes(0),
    tie: winners.length > 1,
  };
  resetInput();
  hideCountdown();
  setPhase('over');
  timerEl.classList.remove('is-urgent');
  for (let p = 0; p < 4; p++) hudCells[p].stun.classList.remove('show');
  showResult(state.result);
}

function showResult(result) {
  const { winners, reason, counts, finished, humanWon, tie } = result;
  winnerCard.scrollTop = 0;
  const names = winners.map((i) => CHARACTER_BY_ID[state.assignments[i]].name);
  const only = winners.length === 1 ? winners[0] : -1;

  // Title, eyebrow, avatar.
  winnerTitleEl.classList.remove('is-loss', 'is-tie');
  if (tie) {
    winnerTitleEl.textContent = '¡EMPATE!';
    winnerTitleEl.classList.add('is-tie');
    winnerEyebrowEl.textContent = 'FIN DE LA PARTIDA';
    winnerAvatarEl.style.setProperty('--winner-color', '#8fdcff');
    winnerAvatarEl.innerHTML = STAR_MEDAL_SVG;
    winnerSubtitleEl.textContent = `¡Vaya duelo! ${names.join(' y ')} han acabado con las mismas casillas. ¿Otra ronda para desempatar?`;
    winnerReasonEl.textContent = reason === 'complete' ? 'Dibujos completados a la vez' : 'Tiempo agotado · Empate en casillas';
  } else {
    const idx = only >= 0 ? only : winners[0];
    const meta = CHARACTER_BY_ID[state.assignments[idx]];
    winnerTitleEl.textContent = `¡GANA ${meta.name.toUpperCase()}!`;
    winnerAvatarEl.style.setProperty('--winner-color', meta.color);
    winnerAvatarEl.innerHTML = avatarSvg(meta.id, 96);
    if (humanWon) {
      winnerEyebrowEl.textContent = '¡CAMPEÓN DEL EQUILIBRIO!';
      winnerSubtitleEl.textContent =
        reason === 'complete'
          ? '¡Tu marco se ha inclinado justo donde hacía falta! Has completado el dibujo secreto.'
          : '¡Buen pulso! Has destapado más casillas que nadie cuando se ha acabado el tiempo.';
    } else {
      winnerTitleEl.classList.add('is-loss');
      winnerEyebrowEl.textContent = 'FIN DE LA PARTIDA';
      winnerSubtitleEl.textContent =
        reason === 'complete'
          ? 'La CPU ha completado su dibujo antes que nadie. ¡Pide la revancha!'
          : 'La CPU ha destapado más casillas al acabar el tiempo. ¡La próxima es tuya!';
    }
    if (reason === 'complete') {
      winnerReasonEl.textContent = `Dibujo completado · ${Math.max(...counts)}/${TOTAL_TILES} casillas`;
    } else {
      winnerReasonEl.textContent = `Tiempo agotado · ${Math.max(...counts)}/${TOTAL_TILES} casillas`;
    }
  }

  // Ranking.
  const order = [0, 1, 2, 3].sort(
    (a, b) => counts[b] - counts[a] || Number(finished[b]) - Number(finished[a]) || a - b,
  );
  rankingEl.innerHTML = '';
  order.forEach((idx, pos) => {
    const meta = CHARACTER_BY_ID[state.assignments[idx]];
    const li = document.createElement('li');
    if (winners.includes(idx)) li.classList.add('is-winner');
    const tag = idx === 0 ? '<span class="rank-tag">TÚ</span>' : `<span class="rank-tag cpu">CPU ${idx}</span>`;
    const pct = Math.round((counts[idx] / TOTAL_TILES) * 100);
    li.innerHTML = `
      <span class="rank-pos">${pos + 1}</span>
      <span class="rank-avatar" style="--c:${meta.color}">${avatarSvg(meta.id, 32)}</span>
      <span class="rank-name">${meta.name}${tag}</span>
      <span class="rank-bar" aria-hidden="true"><i style="width:${pct}%;--c:${meta.color}"></i></span>
      <span class="rank-count">${counts[idx]}<small>/${TOTAL_TILES}</small></span>
    `;
    rankingEl.appendChild(li);
  });

  // Restart the pop-in animation and reveal the overlay.
  winnerCard.style.animation = 'none';
  void winnerCard.offsetWidth;
  winnerCard.style.animation = '';
  winnerEl.classList.remove('is-hidden');
  winnerEl.removeAttribute('aria-hidden');
  startConfetti();

  if (tie) sound.tie();
  else if (humanWon) sound.win();
  else sound.lose();

  state.focusTimer = window.setTimeout(() => {
    if (state.phase === 'over') replayBtn.focus({ preventScroll: true });
  }, 700);
}

function showMenu() {
  clearTimeout(state.focusTimer);
  stopConfetti();
  resetInput();
  hideCountdown();
  sound.click();
  applyAssignments(true);
  state.sims = makeSims(state.difficulty);
  views.forEach((v) => v.reset());
  resetHud();
  state.timeLeft = GAME_TIME;
  setPhase('menu');
  winnerEl.classList.add('is-hidden');
  winnerEl.setAttribute('aria-hidden', 'true');
  menuEl.classList.remove('is-hidden');
  menuEl.removeAttribute('aria-hidden');
  if (menuPanel) menuPanel.scrollTop = 0;
}

// ---------------------------------------------------------------------------
// Update loop
// ---------------------------------------------------------------------------
let lastFrame = 0;

function update(dt) {
  state.clock += dt;

  if (state.phase === 'menu') {
    for (let i = 0; i < 4; i++) views[i].update(state.sims[i], dt, state.clock, true);
    return;
  }

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    if (state.countdown <= COUNTDOWN_TIME) {
      if (state.countdown <= 0) {
        goLive();
      } else {
        const n = Math.ceil(state.countdown);
        if (n !== state.lastCount) {
          state.lastCount = n;
          showCountdown(String(n));
          sound.count();
        }
      }
    }
    for (let i = 0; i < 4; i++) views[i].update(state.sims[i], dt, state.clock, false);
    return;
  }

  if (state.phase === 'playing') {
    if (state.goTimer > 0) {
      state.goTimer -= dt;
      if (state.goTimer <= 0) hideCountdown();
    }
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      updateTimerHud();
      for (let i = 0; i < 4; i++) views[i].update(state.sims[i], dt, state.clock, false);
      endGame('time');
      return;
    }

    for (let i = 0; i < 4; i++) {
      const input = i === 0 ? getHumanInput() : null;
      const events = stepArena(state.sims[i], input, dt, i !== 0);
      handleEvents(i, events);
    }
    for (let i = 0; i < 4; i++) {
      const cell = hudCells[i];
      const stunned = state.sims[i].player.stun > 0;
      cell.stun.classList.toggle('show', stunned);
      views[i].update(state.sims[i], dt, state.clock, false);
    }
    updateTimerHud();
    if (state.sims.some((s) => s.finished)) {
      endGame('complete');
    }
    return;
  }

  if (state.phase === 'over') {
    for (let i = 0; i < 4; i++) views[i].update(state.sims[i], dt, state.clock, false);
    updateConfetti(dt);
  }
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  update(dt);
  renderFrame();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function init() {
  try {
    await document.fonts.ready;
  } catch {
    /* fonts fall back gracefully */
  }

  countdownEl = $('#countdown');
  timerEl = $('#timer');
  timerValueEl = $('#timerValue');
  menuEl = $('#menu');
  menuPanel = $('.menu-panel', menuEl);
  winnerEl = $('#winner');
  winnerCard = $('.winner-card', winnerEl);
  winnerTitleEl = $('#winnerTitle');
  winnerSubtitleEl = $('#winnerSubtitle');
  winnerReasonEl = $('#winnerReason');
  winnerEyebrowEl = $('#winnerEyebrow');
  winnerAvatarEl = $('#winnerAvatar');
  rankingEl = $('#ranking');
  replayBtn = $('#replayBtn');
  menuBtn = $('#menuBtn');
  playBtn = $('#playBtn');
  soundBtnMenu = $('#soundBtnMenu');
  confetti.canvas = $('#confetti');
  resizeConfetti();

  buildSky();
  buildHud();
  buildMenu();
  updateSoundUI();

  try {
    initScene();
  } catch (err) {
    console.error(err);
    return;
  }

  state.sims = makeSims(state.difficulty);
  views.forEach((v) => v.reset());
  applyAssignments(true);
  resetHud();
  setPhase('menu');
  winnerEl.classList.add('is-hidden');
  winnerEl.setAttribute('aria-hidden', 'true');
  measureCells();

  // UI events.
  playBtn.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    startGame();
  });
  replayBtn.addEventListener('click', () => {
    sound.unlock();
    sound.click();
    startGame();
  });
  menuBtn.addEventListener('click', () => showMenu());
  soundBtnMenu.addEventListener('click', toggleSound);

  bindGlobalInput();
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => window.setTimeout(handleResize, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', handleResize);

  handleResize();
  requestAnimationFrame(() => {
    handleResize();
  });

  lastFrame = performance.now();
  requestAnimationFrame(frame);
}

init();
