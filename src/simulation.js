// Pure gameplay simulation for "Marcos Locos".
// No rendering code lives here so the rules can be tuned and tested in Node.

export const GRID_COLS = 10;
export const GRID_ROWS = 5;
export const TILES_COUNT = GRID_COLS * GRID_ROWS;
export const TILE_PITCH = 1.24;
export const TILE_SIZE = 1.16;
export const HALF_TILE = TILE_SIZE / 2;
export const RIM_MARGIN = 0.46;
export const DISC_RADIUS = 0.5;
export const PLAYER_RADIUS = 0.33;
export const MAX_TILT = 0.25;
export const GAME_TIME = 45;
export const STUN_TIME = 1.0;
export const COUNTDOWN_TIME = 3.0;
export const JUMP_VELOCITY = 7.2;
export const GRAVITY = 22;
export const PLAYER_MAX_SPEED = 4.6;
export const DISC_WEIGHT = 0.3;
export const PLAYER_WEIGHT = 1.0;
export const DEFAULT_SHAPE = { cols: GRID_COLS, rows: GRID_ROWS };
// Kept for backwards compatibility with older scripts/tests.
export const GRID = GRID_COLS;

/**
 * Panels are twice as big as the original 5x5 board: 50 tiles in landscape
 * (10x5) and the same 50 tiles rotated for portrait phones (5x10).
 */
export function shapeForViewport(width, height) {
  return width >= height ? { cols: GRID_COLS, rows: GRID_ROWS } : { cols: GRID_ROWS, rows: GRID_COLS };
}

export function metricsFor(cols = GRID_COLS, rows = GRID_ROWS) {
  const halfX = (cols * TILE_PITCH) / 2;
  const halfZ = (rows * TILE_PITCH) / 2;
  const rimX = halfX + RIM_MARGIN;
  const rimZ = halfZ + RIM_MARGIN;
  return {
    cols,
    rows,
    tileCount: cols * rows,
    halfX,
    halfZ,
    rimX,
    rimZ,
    discLimitX: rimX - DISC_RADIUS - 0.12,
    discLimitZ: rimZ - DISC_RADIUS - 0.12,
    playerLimitX: rimX - PLAYER_RADIUS - 0.12,
    playerLimitZ: rimZ - PLAYER_RADIUS - 0.12,
  };
}

const TILT_STIFFNESS = 72;
const TILT_DAMPING = 13.5;
const SLIDE_GRAVITY = 30;
const DISC_DRAG = 0.42;
const DISC_MAX_SPEED = 5.3;
const DISC_RESTITUTION = 0.6;

export const DIFFICULTIES = {
  easy: {
    key: 'easy',
    label: 'Fácil',
    react: 1.5,
    speed: 0.72,
    jumpSkill: 0.16,
    evade: 0.25,
    jumpCooldown: 3.0,
    idleChance: 0.3,
    idleTime: 0.85,
    radius: 2.7,
    tileAim: 0.05,
    pull: 2.0,
    err: 0.2,
    posNoise: 0,
    lead: 0,
    chain: 0,
  },
  medium: {
    key: 'medium',
    label: 'Media',
    react: 0.85,
    speed: 0.76,
    jumpSkill: 0.6,
    evade: 0.65,
    jumpCooldown: 2.0,
    idleChance: 0.6,
    idleTime: 0.8,
    radius: 2.8,
    tileAim: 0.65,
    pull: 2.2,
    err: 0.2,
    posNoise: 0.3,
    lead: 0.05,
    chain: 0,
  },
  hard: {
    key: 'hard',
    label: 'Difícil',
    react: 0.2,
    speed: 0.95,
    jumpSkill: 0.9,
    evade: 0.92,
    jumpCooldown: 1.2,
    idleChance: 0.02,
    idleTime: 0.2,
    radius: 2.8,
    tileAim: 1,
    pull: 2.9,
    err: 0.04,
    posNoise: 0.2,
    lead: 0.22,
    chain: 0.3,
  },
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function tilePosition(index, cols = GRID_COLS, rows = GRID_ROWS) {
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: (col - (cols - 1) / 2) * TILE_PITCH,
    z: (row - (rows - 1) / 2) * TILE_PITCH,
    col,
    row,
  };
}

export function createArena(index, difficulty = 'medium', isHuman = false, shape = DEFAULT_SHAPE) {
  const cfg = DIFFICULTIES[difficulty] || DIFFICULTIES.medium;
  const cols = Math.max(2, Math.floor(shape?.cols || GRID_COLS));
  const rows = Math.max(2, Math.floor(shape?.rows || GRID_ROWS));
  const metrics = metricsFor(cols, rows);
  const arena = {
    index,
    difficulty: cfg.key,
    isHuman: !!isHuman,
    maxSpeedScale: isHuman ? 1 : cfg.speed,
    elapsed: 0,
    finished: false,
    winner: false,
    events: [],
    ...metrics,
    player: {
      x: 0,
      z: 0.15,
      y: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      stun: 0,
      invuln: 0,
      hits: 0,
      jumps: 0,
    },
    disc: {
      x: -TILE_PITCH * 1.5,
      z: TILE_PITCH * 0.5,
      vx: 0,
      vz: 0,
      spin: 0,
    },
    // tilt.x is rotation around X (tips toward +Z / the camera),
    // tilt.z is rotation around Z (tips toward -X).
    tilt: { x: 0, z: 0, vx: 0, vz: 0 },
    revealed: new Array(metrics.tileCount).fill(false),
    count: 0,
    ai: {
      cfg,
      think: 0,
      targetX: 0,
      targetZ: 0,
      jumpCooldown: 0,
      idle: 0,
      threat: false,
      jumpRoll: 1,
      evadeRoll: 1,
    },
  };
  return arena;
}

export function resetArena(arena, difficulty = arena.difficulty, shape = null) {
  const nextShape = shape || { cols: arena.cols, rows: arena.rows };
  const fresh = createArena(arena.index, difficulty, arena.isHuman, nextShape);
  // Preserve the arena object identity and events array.
  for (const key of Object.keys(arena)) {
    if (key !== 'events') delete arena[key];
  }
  Object.assign(arena, fresh, { events: arena.events || [] });
  arena.events.length = 0;
  return arena;
}

function setIdle(arena) {
  const { ai, cfg } = { ai: arena.ai, cfg: arena.ai.cfg };
  ai.idle = cfg.idleTime * (0.8 + Math.random() * 0.4);
}

function chooseAITarget(arena) {
  const { ai, disc, revealed } = arena;
  const cfg = ai.cfg;
  ai.think = cfg.react * (0.85 + Math.random() * 0.3);
  if (Math.random() < cfg.idleChance) {
    setIdle(arena);
    return;
  }

  let targetIndex = -1;
  if (Math.random() < cfg.tileAim) {
    const fx = disc.x + disc.vx * cfg.lead;
    const fz = disc.z + disc.vz * cfg.lead;
    // Look for the shortest path to a nearby unrevealed tile. The old "nearest
    // tile" rule used world units, which accidentally favoured the narrow axis
    // on rectangular boards, so distances are normalised by the panel shape.
    const normX = 1 / arena.rimX;
    const normZ = 1 / arena.rimZ;
    let bestScore = -Infinity;
    for (let i = 0; i < revealed.length; i++) {
      if (revealed[i]) continue;
      const t = tilePosition(i, arena.cols, arena.rows);
      const dLead = Math.hypot((t.x - fx) * normX, (t.z - fz) * normZ);
      const dNow = Math.hypot((t.x - disc.x) * normX, (t.z - disc.z) * normZ);
      let score = -(dLead * 0.64 + dNow * 0.36);
      if (cfg.chain > 0) {
        if (t.row > 0 && !revealed[i - arena.cols]) score += cfg.chain;
        if (t.row < arena.rows - 1 && !revealed[i + arena.cols]) score += cfg.chain;
        if (t.col > 0 && !revealed[i - 1]) score += cfg.chain;
        if (t.col < arena.cols - 1 && !revealed[i + 1]) score += cfg.chain;
      }
      if (score > bestScore) {
        bestScore = score;
        targetIndex = i;
      }
    }
  }

  if (targetIndex >= 0) {
    const tile = tilePosition(targetIndex, arena.cols, arena.rows);
    let ux = tile.x - disc.x;
    let uz = tile.z - disc.z;
    let len = Math.hypot(ux, uz);
    if (len < 0.35) {
      const sp = Math.hypot(disc.vx, disc.vz);
      if (sp > 0.3) {
        ux = disc.vx / sp;
        uz = disc.vz / sp;
      } else {
        const a = Math.random() * Math.PI * 2;
        ux = Math.cos(a);
        uz = Math.sin(a);
      }
      len = 1;
    }
    ux /= len;
    uz /= len;
    if (cfg.err > 0) {
      ux += (Math.random() * 2 - 1) * cfg.err;
      uz += (Math.random() * 2 - 1) * cfg.err;
      const l2 = Math.hypot(ux, uz) || 1;
      ux /= l2;
      uz /= l2;
    }
    // Weighted balance: (wP * p + wD * d) / (wP + wD).
    // Solve for the player position that tilts the frame in the wanted direction.
    // Pull scales with the panel axes so every panel tilts just as decisively.
    const jitter = 0.9 + Math.random() * 0.2;
    const pullX = cfg.pull * (arena.rimX / 4.4) * jitter;
    const pullZ = cfg.pull * (arena.rimZ / 4.4) * jitter;
    const ratio = DISC_WEIGHT / PLAYER_WEIGHT;
    ai.targetX = clamp(
      ux * pullX * (1 + ratio) - ratio * disc.x,
      -arena.playerLimitX * 0.96,
      arena.playerLimitX * 0.96,
    );
    ai.targetZ = clamp(
      uz * pullZ * (1 + ratio) - ratio * disc.z,
      -arena.playerLimitZ * 0.96,
      arena.playerLimitZ * 0.96,
    );
    if (cfg.posNoise > 0) {
      const a = Math.atan2(uz, ux) + (Math.random() - 0.5) * Math.PI * 1.4;
      const n = cfg.posNoise * (0.4 + Math.random() * 0.6);
      ai.targetX = clamp(ai.targetX + Math.cos(a) * n, -arena.playerLimitX, arena.playerLimitX);
      ai.targetZ = clamp(ai.targetZ + Math.sin(a) * n, -arena.playerLimitZ, arena.playerLimitZ);
    }
  } else {
    // Wandering: pick a casual spot on the frame and tilt towards it.
    const frac = clamp((cfg.radius / 3.86) * (0.45 + Math.random() * 0.55), 0.12, 0.92);
    const ang = Math.random() * Math.PI * 2;
    ai.targetX = clamp(Math.cos(ang) * frac * arena.playerLimitX, -arena.playerLimitX * 0.94, arena.playerLimitX * 0.94);
    ai.targetZ = clamp(Math.sin(ang) * frac * arena.playerLimitZ, -arena.playerLimitZ * 0.94, arena.playerLimitZ * 0.94);
  }
}

function steerToward(player, tx, tz, gain) {
  let dx = tx - player.x;
  let dz = tz - player.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.08) return { x: 0, z: 0, jump: false };
  dx /= len;
  dz /= len;
  const reach = clamp(len / 0.55, 0, 1) * gain;
  return { x: dx * reach, z: dz * reach, jump: false };
}

function computeAIInput(arena, dt) {
  const { ai, player, disc } = arena;
  const cfg = ai.cfg;
  ai.jumpCooldown = Math.max(0, ai.jumpCooldown - dt);

  if (ai.idle > 0) {
    // Distracted CPU: strolls back to the middle, levelling the frame so the
    // disc slows down instead of being steered.
    ai.idle -= dt;
    if (ai.idle <= 0) ai.think = cfg.react * 0.6;
    return steerToward(player, 0, 0, 0.7);
  }

  ai.think -= dt;
  if (ai.think <= 0) {
    chooseAITarget(arena);
    if (ai.idle > 0) return steerToward(player, 0, 0, 0.7);
  }

  const rx = player.x - disc.x;
  const rz = player.z - disc.z;
  const dist = Math.hypot(rx, rz) || 0.0001;
  const nx = rx / dist;
  const nz = rz / dist;
  const closing = (disc.vx - player.vx) * nx + (disc.vz - player.vz) * nz;
  const gap = dist - (DISC_RADIUS + PLAYER_RADIUS);
  const timeToHit = gap / Math.max(closing, 0.05);
  const threat = closing > 0.3 && dist < 2.5 && gap < 1.8 && timeToHit < 0.46;

  if (threat && !ai.threat) {
    ai.threat = true;
    ai.jumpRoll = Math.random();
    ai.evadeRoll = Math.random();
  } else if (!threat) {
    ai.threat = false;
  }

  let tx = ai.targetX;
  let tz = ai.targetZ;
  let jump = false;

  if (threat) {
    if (ai.jumpRoll < cfg.jumpSkill) {
      if (timeToHit < 0.25 && ai.jumpCooldown <= 0 && player.grounded) {
        jump = true;
        ai.jumpCooldown = cfg.jumpCooldown;
      }
    } else if (ai.evadeRoll < cfg.evade) {
      tx = clamp(player.x + nx * 2.7 + disc.vx * 0.08, -arena.playerLimitX, arena.playerLimitX);
      tz = clamp(player.z + nz * 2.7 + disc.vz * 0.08, -arena.playerLimitZ, arena.playerLimitZ);
    } else {
      return { x: 0, z: 0, jump: false };
    }
  }

  const input = steerToward(player, tx, tz, 1);
  input.jump = jump;
  return input;
}

function revealAt(arena, index) {
  if (arena.revealed[index]) return;
  arena.revealed[index] = true;
  arena.count += 1;
  const t = tilePosition(index, arena.cols, arena.rows);
  arena.events.push({ type: 'reveal', tile: index, row: t.row, col: t.col, count: arena.count });
  if (arena.count === arena.tileCount) {
    arena.finished = true;
    arena.events.push({ type: 'complete', count: arena.count });
  }
}

function stepSub(arena, input, h, allowJump) {
  const p = arena.player;
  const d = arena.disc;
  const tilt = arena.tilt;

  // --- Timers -------------------------------------------------------------
  if (p.stun > 0) p.stun = Math.max(0, p.stun - h);
  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - h);
  const stunned = p.stun > 0;

  // --- Player horizontal motion -------------------------------------------
  let ix = stunned ? 0 : clamp(input.x, -1, 1);
  let iz = stunned ? 0 : clamp(input.z, -1, 1);
  const mag = Math.hypot(ix, iz);
  if (mag > 1) {
    ix /= mag;
    iz /= mag;
  }

  // Slope acceleration also nudges the player gently downhill.
  const nLen = 1;
  const ny = Math.cos(tilt.z) * Math.cos(tilt.x);
  const slopeAx = SLIDE_GRAVITY * (-Math.sin(tilt.z)) * ny;
  const slopeAz = SLIDE_GRAVITY * Math.cos(tilt.z) * Math.sin(tilt.x) * ny;

  if (p.grounded) {
    const control = stunned ? 0 : 33;
    p.vx += (ix * control + slopeAx * 0.32) * h;
    p.vz += (iz * control + slopeAz * 0.32) * h;
    const drag = stunned ? 9 : mag > 0.05 ? 3.8 : 6.4;
    const f = Math.exp(-drag * h);
    p.vx *= f;
    p.vz *= f;
  } else {
    const control = stunned ? 0 : 13;
    p.vx += ix * control * h;
    p.vz += iz * control * h;
    const f = Math.exp(-0.55 * h);
    p.vx *= f;
    p.vz *= f;
  }

  const maxSpeed = PLAYER_MAX_SPEED * arena.maxSpeedScale * (stunned ? 0.5 : 1);
  const sp = Math.hypot(p.vx, p.vz);
  if (sp > maxSpeed) {
    const s = maxSpeed / sp;
    p.vx *= s;
    p.vz *= s;
  }

  // Jump ---------------------------------------------------------------
  if (allowJump && input.jump && p.grounded && !stunned) {
    p.vy = JUMP_VELOCITY;
    p.grounded = false;
    p.jumps += 1;
    arena.events.push({ type: 'jump' });
  }

  p.x += p.vx * h;
  p.z += p.vz * h;

  if (p.x > arena.playerLimitX) {
    p.x = arena.playerLimitX;
    if (p.vx > 0) p.vx *= -0.25;
  } else if (p.x < -arena.playerLimitX) {
    p.x = -arena.playerLimitX;
    if (p.vx < 0) p.vx *= -0.25;
  }
  if (p.z > arena.playerLimitZ) {
    p.z = arena.playerLimitZ;
    if (p.vz > 0) p.vz *= -0.25;
  } else if (p.z < -arena.playerLimitZ) {
    p.z = -arena.playerLimitZ;
    if (p.vz < 0) p.vz *= -0.25;
  }

  // Vertical motion ------------------------------------------------------
  if (!p.grounded) {
    p.vy -= GRAVITY * h;
    p.y += p.vy * h;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
      arena.events.push({ type: 'land' });
    }
  } else {
    p.y = 0;
  }
  void nLen;

  // --- Platform tilt ------------------------------------------------------
  const playerWeight = p.y > 0.12 ? 0.34 : PLAYER_WEIGHT;
  const total = playerWeight + DISC_WEIGHT;
  const avgX = (p.x * playerWeight + d.x * DISC_WEIGHT) / total;
  const avgZ = (p.z * playerWeight + d.z * DISC_WEIGHT) / total;
  const targetRx = clamp((avgZ / arena.rimZ) * 2, -1, 1) * MAX_TILT;
  const targetRz = -clamp((avgX / arena.rimX) * 2, -1, 1) * MAX_TILT;

  tilt.vx += ((targetRx - tilt.x) * TILT_STIFFNESS - tilt.vx * TILT_DAMPING) * h;
  tilt.vz += ((targetRz - tilt.z) * TILT_STIFFNESS - tilt.vz * TILT_DAMPING) * h;
  tilt.x = clamp(tilt.x + tilt.vx * h, -MAX_TILT * 1.06, MAX_TILT * 1.06);
  tilt.z = clamp(tilt.z + tilt.vz * h, -MAX_TILT * 1.06, MAX_TILT * 1.06);

  // --- Disc motion --------------------------------------------------------
  const ny2 = Math.cos(tilt.z) * Math.cos(tilt.x);
  const discAx = SLIDE_GRAVITY * (-Math.sin(tilt.z)) * ny2;
  const discAz = SLIDE_GRAVITY * Math.cos(tilt.z) * Math.sin(tilt.x) * ny2;
  d.vx += (discAx - DISC_DRAG * d.vx) * h;
  d.vz += (discAz - DISC_DRAG * d.vz) * h;

  const dSpeed = Math.hypot(d.vx, d.vz);
  if (dSpeed > DISC_MAX_SPEED) {
    const s = DISC_MAX_SPEED / dSpeed;
    d.vx *= s;
    d.vz *= s;
  }
  d.x += d.vx * h;
  d.z += d.vz * h;
  // Spin is mostly visual, driven by travel speed.
  d.spin += (dSpeed * 1.9 + Math.abs(d.vx - d.vz) * 0.4) * h;

  let bumped = false;
  if (d.x > arena.discLimitX) {
    d.x = arena.discLimitX;
    if (d.vx > 0) {
      if (d.vx > 1.4) bumped = true;
      d.vx *= -DISC_RESTITUTION;
    }
  } else if (d.x < -arena.discLimitX) {
    d.x = -arena.discLimitX;
    if (d.vx < 0) {
      if (d.vx < -1.4) bumped = true;
      d.vx *= -DISC_RESTITUTION;
    }
  }
  if (d.z > arena.discLimitZ) {
    d.z = arena.discLimitZ;
    if (d.vz > 0) {
      if (d.vz > 1.4) bumped = true;
      d.vz *= -DISC_RESTITUTION;
    }
  } else if (d.z < -arena.discLimitZ) {
    d.z = -arena.discLimitZ;
    if (d.vz < 0) {
      if (d.vz < -1.4) bumped = true;
      d.vz *= -DISC_RESTITUTION;
    }
  }
  if (bumped) arena.events.push({ type: 'bump' });

  // --- Disc vs player -----------------------------------------------------
  let cx = p.x - d.x;
  let cz = p.z - d.z;
  let cd = Math.hypot(cx, cz);
  const touchDist = DISC_RADIUS + PLAYER_RADIUS;
  if (cd < touchDist && p.y < 0.72 && p.invuln <= 0) {
    if (cd < 0.0001) {
      cx = 0.6;
      cz = 0.8;
      cd = 1;
    }
    const nx = cx / cd;
    const nz = cz / cd;
    const impact = Math.max(3.3, Math.hypot(d.vx, d.vz) * 0.85);
    // Disc bounces away from the player, player gets knocked back a little.
    d.x = p.x - nx * (touchDist + 0.1);
    d.z = p.z - nz * (touchDist + 0.1);
    d.x = clamp(d.x, -arena.discLimitX, arena.discLimitX);
    d.z = clamp(d.z, -arena.discLimitZ, arena.discLimitZ);
    d.vx = -nx * impact;
    d.vz = -nz * impact;
    p.vx += nx * 3.1;
    p.vz += nz * 3.1;
    p.stun = STUN_TIME;
    p.invuln = STUN_TIME + 0.1;
    p.hits += 1;
    arena.events.push({ type: 'stun', x: (p.x + d.x) / 2, z: (p.z + d.z) / 2 });
  }

  // --- Tile reveals -------------------------------------------------------
  for (let i = 0; i < arena.revealed.length; i++) {
    if (arena.revealed[i]) continue;
    const t = tilePosition(i, arena.cols, arena.rows);
    if (Math.abs(d.x - t.x) <= HALF_TILE && Math.abs(d.z - t.z) <= HALF_TILE) {
      revealAt(arena, i);
    }
  }
}

/**
 * Advance one arena.
 * @param arena arena created by createArena
 * @param input {x, z, jump} where jump is an edge-triggered request
 * @param dt seconds
 * @param ai boolean, true for CPU controlled arenas
 */
export function stepArena(arena, input, dt, ai) {
  arena.events.length = 0;
  if (arena.finished) {
    // Let the winner keep gliding gently while the result screen appears.
    dt = Math.min(dt, 0.033);
  }
  const clampedDt = clamp(dt, 0, 0.05);
  const aiInput = ai ? computeAIInput(arena, clampedDt) : null;
  const useInput = aiInput || input || { x: 0, z: 0, jump: false };
  const steps = Math.max(1, Math.ceil(clampedDt / (1 / 120)));
  const h = clampedDt / steps;
  for (let s = 0; s < steps; s++) {
    stepSub(arena, useInput, h, s === 0);
  }
  arena.elapsed += clampedDt;
  return arena.events;
}

export function ranking(arenas) {
  return arenas
    .map((a, i) => ({ index: i, count: a.count, finished: a.finished, elapsed: a.elapsed }))
    .sort((a, b) => b.count - a.count || a.elapsed - b.elapsed);
}
