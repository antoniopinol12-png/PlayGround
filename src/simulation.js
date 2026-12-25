// Pure gameplay simulation for "Marcos Locos".
// No rendering code lives here so the rules can be tuned and tested in Node.

export const GRID = 5;
export const TILE_PITCH = 1.54;
export const TILE_SIZE = 1.46;
export const HALF_TILE = TILE_SIZE / 2;
export const RIM = 4.4;
export const DISC_RADIUS = 0.56;
export const PLAYER_RADIUS = 0.36;
export const DISC_LIMIT = RIM - DISC_RADIUS - 0.18;
export const PLAYER_LIMIT = RIM - PLAYER_RADIUS - 0.18;
export const MAX_TILT = 0.25;
export const GAME_TIME = 30;
export const STUN_TIME = 1.0;
export const COUNTDOWN_TIME = 3.0;
export const JUMP_VELOCITY = 7.2;
export const GRAVITY = 22;
export const PLAYER_MAX_SPEED = 4.2;
export const DISC_WEIGHT = 0.3;
export const PLAYER_WEIGHT = 1.0;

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

export function tilePosition(index) {
  const col = index % GRID;
  const row = Math.floor(index / GRID);
  return {
    x: (col - (GRID - 1) / 2) * TILE_PITCH,
    z: (row - (GRID - 1) / 2) * TILE_PITCH,
    col,
    row,
  };
}

export function createArena(index, difficulty = 'medium', isHuman = false) {
  const cfg = DIFFICULTIES[difficulty] || DIFFICULTIES.medium;
  const arena = {
    index,
    difficulty: cfg.key,
    isHuman: !!isHuman,
    maxSpeedScale: isHuman ? 1 : cfg.speed,
    elapsed: 0,
    finished: false,
    winner: false,
    events: [],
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
      x: -TILE_PITCH,
      z: TILE_PITCH,
      vx: 0,
      vz: 0,
      spin: 0,
    },
    // tilt.x is rotation around X (tips toward +Z / the camera),
    // tilt.z is rotation around Z (tips toward -X).
    tilt: { x: 0, z: 0, vx: 0, vz: 0 },
    revealed: new Array(GRID * GRID).fill(false),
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

export function resetArena(arena, difficulty = arena.difficulty) {
  const fresh = createArena(arena.index, difficulty, arena.isHuman);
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
    let bestScore = -Infinity;
    for (let i = 0; i < revealed.length; i++) {
      if (revealed[i]) continue;
      const t = tilePosition(i);
      const dLead = Math.hypot(t.x - fx, t.z - fz);
      const dNow = Math.hypot(t.x - disc.x, t.z - disc.z);
      let score = -(dLead * 0.64 + dNow * 0.36);
      if (cfg.chain > 0) {
        if (t.row > 0 && !revealed[i - GRID]) score += cfg.chain;
        if (t.row < GRID - 1 && !revealed[i + GRID]) score += cfg.chain;
        if (t.col > 0 && !revealed[i - 1]) score += cfg.chain;
        if (t.col < GRID - 1 && !revealed[i + 1]) score += cfg.chain;
      }
      if (score > bestScore) {
        bestScore = score;
        targetIndex = i;
      }
    }
  }

  if (targetIndex >= 0) {
    const tile = tilePosition(targetIndex);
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
    const pull = cfg.pull * (0.9 + Math.random() * 0.2);
    const ratio = DISC_WEIGHT / PLAYER_WEIGHT;
    ai.targetX = clamp(ux * pull * (1 + ratio) - ratio * disc.x, -PLAYER_LIMIT * 0.94, PLAYER_LIMIT * 0.94);
    ai.targetZ = clamp(uz * pull * (1 + ratio) - ratio * disc.z, -PLAYER_LIMIT * 0.94, PLAYER_LIMIT * 0.94);
    if (cfg.posNoise > 0) {
      const a = Math.atan2(uz, ux) + (Math.random() - 0.5) * Math.PI * 1.4;
      const n = cfg.posNoise * (0.4 + Math.random() * 0.6);
      ai.targetX = clamp(ai.targetX + Math.cos(a) * n, -PLAYER_LIMIT, PLAYER_LIMIT);
      ai.targetZ = clamp(ai.targetZ + Math.sin(a) * n, -PLAYER_LIMIT, PLAYER_LIMIT);
    }
  } else {
    // Wandering: pick a casual spot on the frame and tilt towards it.
    const r = cfg.radius * (0.45 + Math.random() * 0.55);
    const ang = Math.random() * Math.PI * 2;
    ai.targetX = clamp(Math.cos(ang) * r, -PLAYER_LIMIT * 0.92, PLAYER_LIMIT * 0.92);
    ai.targetZ = clamp(Math.sin(ang) * r, -PLAYER_LIMIT * 0.92, PLAYER_LIMIT * 0.92);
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
      tx = clamp(player.x + nx * 2.7 + disc.vx * 0.08, -PLAYER_LIMIT, PLAYER_LIMIT);
      tz = clamp(player.z + nz * 2.7 + disc.vz * 0.08, -PLAYER_LIMIT, PLAYER_LIMIT);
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
  const t = tilePosition(index);
  arena.events.push({ type: 'reveal', tile: index, row: t.row, col: t.col, count: arena.count });
  if (arena.count === GRID * GRID) arena.finished = true;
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

  if (p.x > PLAYER_LIMIT) {
    p.x = PLAYER_LIMIT;
    if (p.vx > 0) p.vx *= -0.25;
  } else if (p.x < -PLAYER_LIMIT) {
    p.x = -PLAYER_LIMIT;
    if (p.vx < 0) p.vx *= -0.25;
  }
  if (p.z > PLAYER_LIMIT) {
    p.z = PLAYER_LIMIT;
    if (p.vz > 0) p.vz *= -0.25;
  } else if (p.z < -PLAYER_LIMIT) {
    p.z = -PLAYER_LIMIT;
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
  const targetRx = clamp((avgZ / RIM) * 2, -1, 1) * MAX_TILT;
  const targetRz = -clamp((avgX / RIM) * 2, -1, 1) * MAX_TILT;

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
  if (d.x > DISC_LIMIT) {
    d.x = DISC_LIMIT;
    if (d.vx > 0) {
      if (d.vx > 1.4) bumped = true;
      d.vx *= -DISC_RESTITUTION;
    }
  } else if (d.x < -DISC_LIMIT) {
    d.x = -DISC_LIMIT;
    if (d.vx < 0) {
      if (d.vx < -1.4) bumped = true;
      d.vx *= -DISC_RESTITUTION;
    }
  }
  if (d.z > DISC_LIMIT) {
    d.z = DISC_LIMIT;
    if (d.vz > 0) {
      if (d.vz > 1.4) bumped = true;
      d.vz *= -DISC_RESTITUTION;
    }
  } else if (d.z < -DISC_LIMIT) {
    d.z = -DISC_LIMIT;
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
    d.x = clamp(d.x, -DISC_LIMIT, DISC_LIMIT);
    d.z = clamp(d.z, -DISC_LIMIT, DISC_LIMIT);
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
    const t = tilePosition(i);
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
