import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GRID, TILE_PITCH, TILE_SIZE, tilePosition } from './simulation.js';
import {
  PICTURES,
  COVER_THEMES,
  makeCoverTexture,
  makeTileTextures,
  makeDiscTexture,
  makeStarShape,
} from './art.js';
import { createCharacter, disposeCharacter, animateCharacter, CHARACTER_BY_ID } from './characters.js';

export const TILE_TOP = 0.39;
export const ARENA_Y = 1.5;
export const ARENA_POSITIONS = [
  [-12, -10],
  [12, -10],
  [-12, 10],
  [12, 10],
];

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.0, ...extra });
}

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

let sharedCoverTextures = null;
let sharedTileTextures = null;
let sharedDiscTexture = null;

function ensureTextures() {
  if (!sharedCoverTextures) sharedCoverTextures = [0, 1, 2, 3].map((i) => makeCoverTexture(i));
  if (!sharedTileTextures) sharedTileTextures = [0, 1, 2, 3].map((i) => makeTileTextures(i));
  if (!sharedDiscTexture) sharedDiscTexture = makeDiscTexture();
}

export class ArenaView {
  constructor(index) {
    ensureTextures();
    this.index = index;
    this.picture = PICTURES[index % PICTURES.length];
    this.theme = COVER_THEMES[index % COVER_THEMES.length];
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.discPulse = 0;
    this.character = null;
    this.timeOffset = index * 1.37;

    const [wx, wz] = ARENA_POSITIONS[index];
    this.worldX = wx;
    this.worldZ = wz;

    this.group = new THREE.Group();
    this.group.position.set(wx, ARENA_Y, wz);
    this.board = new THREE.Group();
    this.group.add(this.board);

    this.coverTopMat = new THREE.MeshStandardMaterial({
      map: sharedCoverTextures[index % 4],
      roughness: 0.5,
      metalness: 0,
    });
    this.tileTopMats = sharedTileTextures[index % 4].map(
      (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.46, metalness: 0 }),
    );
    this.coverSideMat = std(this.theme.dark, { roughness: 0.6 });
    this.tileSideMat = std('#f5e7cd', { roughness: 0.65 });
    this.cornerMat = std('#ff8a1f', { roughness: 0.45 });
    this.underlayMat = std('#1c205b', { roughness: 0.8 });

    this.buildBoard();
    this.buildTiles();
    this.buildDisc();
    this.buildShadows();
    this.buildSparks();
  }

  buildBoard() {
    const board = this.board;

    // Chunky layered frame.
    const shell = new THREE.Mesh(
      new RoundedBoxGeometry(9.1, 0.42, 9.1, 4, 0.24),
      std('#c94f2a', { roughness: 0.62 }),
    );
    shell.position.y = -0.23;
    board.add(shell);

    const frame = new THREE.Mesh(
      new RoundedBoxGeometry(8.8, 0.36, 8.8, 4, 0.26),
      std('#ff9f43', { roughness: 0.55 }),
    );
    frame.position.y = 0.02;
    board.add(frame);

    const innerLip = new THREE.Mesh(
      new RoundedBoxGeometry(8.36, 0.2, 8.36, 3, 0.16),
      std('#ffcf7a', { roughness: 0.6 }),
    );
    innerLip.position.y = 0.14;
    board.add(innerLip);

    const underlay = new THREE.Mesh(new THREE.BoxGeometry(8.04, 0.12, 8.04), this.underlayMat);
    underlay.position.y = 0.225;
    board.add(underlay);

    // Coloured corner bumpers (tinted with the chosen character colour).
    this.cornerCaps = [];
    const capGeo = new RoundedBoxGeometry(0.62, 0.2, 0.62, 3, 0.09);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cap = new THREE.Mesh(capGeo, this.cornerMat);
        cap.position.set(sx * 4.06, 0.24, sz * 4.06);
        board.add(cap);
        this.cornerCaps.push(cap);
      }
    }

    // Front star badge.
    const starGeo = new THREE.ExtrudeGeometry(makeStarShape(0.24, 0.11), { depth: 0.08, bevelEnabled: false });
    const badge = new THREE.Mesh(starGeo, std('#ffe066', { roughness: 0.35, emissive: '#ffae00', emissiveIntensity: 0.2 }));
    badge.position.set(0, 0.02, 4.42);
    board.add(badge);

    // Fulcrum ball under the centre. Mostly hidden, but peeks out as the frame tilts.
    const pivot = new THREE.Mesh(new THREE.SphereGeometry(0.64, 24, 16), std('#ffc233', { roughness: 0.3, metalness: 0.1 }));
    pivot.position.y = -0.76;
    board.add(pivot);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 1.0, 0.24, 24), std('#8a3a20', { roughness: 0.6 }));
    collar.position.y = -0.38;
    board.add(collar);
  }

  buildTiles() {
    this.tiles = [];
    const coverGeo = new THREE.BoxGeometry(1.5, 0.1, 1.5);
    const hiddenGeo = new THREE.BoxGeometry(TILE_SIZE, 0.1, TILE_SIZE);
    const coverMats = [
      this.coverSideMat,
      this.coverSideMat,
      this.coverTopMat,
      this.coverSideMat,
      this.coverSideMat,
      this.coverSideMat,
    ];
    for (let i = 0; i < GRID * GRID; i++) {
      const t = tilePosition(i);
      const cover = new THREE.Mesh(coverGeo, coverMats);
      cover.position.set(t.x, TILE_TOP - 0.05, t.z);
      this.board.add(cover);

      const hiddenMats = [
        this.tileSideMat,
        this.tileSideMat,
        this.tileTopMats[i],
        this.tileSideMat,
        this.tileSideMat,
        this.tileSideMat,
      ];
      const hidden = new THREE.Mesh(hiddenGeo, hiddenMats);
      hidden.position.set(t.x, TILE_TOP - 0.05, t.z);
      hidden.visible = false;
      hidden.scale.set(0.2, 0.2, 0.2);
      this.board.add(hidden);

      this.tiles.push({
        index: i,
        x: t.x,
        z: t.z,
        baseY: TILE_TOP - 0.05,
        cover,
        hidden,
        state: 'hidden',
        t: 0,
        dirX: 0,
        dirZ: 0,
        spinX: 0,
        spinZ: 0,
        lift: 0,
      });
    }
  }

  buildDisc() {
    this.discGroup = new THREE.Group();
    this.discGroup.position.set(-TILE_PITCH, TILE_TOP + 0.14, TILE_PITCH);
    this.board.add(this.discGroup);

    const sideMat = std('#ffc233', { roughness: 0.3, metalness: 0.15 });
    const topMat = new THREE.MeshStandardMaterial({ map: sharedDiscTexture, roughness: 0.36, metalness: 0.0 });
    const bottomMat = std('#a81148', { roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.26, 40), [sideMat, topMat, bottomMat]);
    this.discGroup.add(body);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.062, 12, 44),
      std('#ffd95e', { roughness: 0.3, metalness: 0.15 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.085;
    this.discGroup.add(rim);

    const base = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.07, 10, 40),
      std('#d42a6c', { roughness: 0.45 }),
    );
    base.rotation.x = Math.PI / 2;
    base.position.y = -0.105;
    this.discGroup.add(base);
  }

  buildShadows() {
    const geo = new THREE.CircleGeometry(1, 28);
    this.discShadowMat = new THREE.MeshBasicMaterial({
      color: '#0c1640',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.discShadow = new THREE.Mesh(geo, this.discShadowMat);
    this.discShadow.rotation.x = -Math.PI / 2;
    this.discShadow.position.y = TILE_TOP + 0.012;
    this.discShadow.scale.set(0.66, 0.62, 1);
    this.board.add(this.discShadow);

    this.playerShadowMat = new THREE.MeshBasicMaterial({
      color: '#0c1640',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.playerShadow = new THREE.Mesh(new THREE.CircleGeometry(0.46, 24), this.playerShadowMat);
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.position.y = TILE_TOP + 0.014;
    this.board.add(this.playerShadow);
  }

  buildSparks() {
    this.sparks = [];
    const geo = new THREE.OctahedronGeometry(0.09, 0);
    const colors = ['#ffe14d', '#ffffff', '#ff8fb1', '#7fe3ef', '#ffb703'];
    const mats = colors.map((c) => std(c, { roughness: 0.3, emissive: c, emissiveIntensity: 0.35 }));
    for (let i = 0; i < 30; i++) {
      const mesh = new THREE.Mesh(geo, mats[i % mats.length]);
      mesh.visible = false;
      this.board.add(mesh);
      this.sparks.push({ mesh, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0 });
    }
  }

  emitSparks(x, y, z, count = 7, power = 1) {
    let emitted = 0;
    for (const s of this.sparks) {
      if (s.life > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const speed = (1.1 + Math.random() * 2.0) * power;
      s.life = 0.45 + Math.random() * 0.4;
      s.maxLife = s.life;
      s.vx = Math.cos(a) * speed;
      s.vz = Math.sin(a) * speed;
      s.vy = 2.2 + Math.random() * 2.6 * power;
      s.rx = (Math.random() - 0.5) * 12;
      s.rz = (Math.random() - 0.5) * 12;
      s.mesh.position.set(x, y, z);
      s.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      s.mesh.scale.setScalar(0.7 + Math.random() * 0.7);
      s.mesh.visible = true;
      emitted += 1;
      if (emitted >= count) break;
    }
  }

  setCharacter(id) {
    if (this.character) {
      disposeCharacter(this.character);
      this.character = null;
    }
    const ch = createCharacter(id);
    this.character = ch;
    this.board.add(ch.group);
    const meta = CHARACTER_BY_ID[id] || ch.meta;
    this.cornerMat.color.set(meta.color);
    ch.group.position.set(0, TILE_TOP, 0.7);
  }

  reset() {
    for (const tile of this.tiles) {
      tile.state = 'hidden';
      tile.t = 0;
      tile.cover.visible = true;
      tile.cover.position.set(tile.x, tile.baseY, tile.z);
      tile.cover.rotation.set(0, 0, 0);
      tile.cover.scale.setScalar(1);
      tile.hidden.visible = false;
      tile.hidden.scale.set(0.2, 0.2, 0.2);
      tile.hidden.position.set(tile.x, tile.baseY, tile.z);
    }
    for (const s of this.sparks) {
      s.life = 0;
      s.mesh.visible = false;
    }
    this.discPulse = 0;
    this.shake = 0;
    if (this.character) {
      this.character.squash = 0;
      this.character.group.position.set(0, TILE_TOP, 0.7);
      this.character.group.rotation.set(0, 0, 0);
    }
  }

  triggerReveal(tileIndex, arena) {
    const tile = this.tiles[tileIndex];
    if (!tile || tile.state !== 'hidden') return;
    tile.state = 'flying';
    tile.t = 0;
    const cx = tile.x;
    const cz = tile.z;
    const dx = cx === 0 ? (Math.random() - 0.5) * 2 : Math.sign(cx) * 0.4 + (Math.random() - 0.5);
    const dz = cz === 0 ? (Math.random() - 0.5) * 2 : Math.sign(cz) * 0.4 + (Math.random() - 0.5);
    const dl = Math.hypot(dx, dz) || 1;
    tile.dirX = (dx / dl) * (0.8 + Math.random() * 0.7);
    tile.dirZ = (dz / dl) * (0.8 + Math.random() * 0.7);
    tile.spinX = (Math.random() < 0.5 ? -1 : 1) * (2.5 + Math.random() * 2.5);
    tile.spinZ = (Math.random() < 0.5 ? -1 : 1) * (2.5 + Math.random() * 2.5);
    tile.hidden.visible = true;
    tile.hidden.scale.set(0.2, 0.2, 0.2);
    tile.hidden.position.set(tile.x, tile.baseY, tile.z);
    tile.hidden.rotation.set(0, 0, 0);

    this.emitSparks(tile.x, TILE_TOP + 0.28, tile.z, 8, 0.95);
    void arena;
  }

  triggerImpact(x, z, power = 1) {
    this.emitSparks(x, TILE_TOP + 0.45, z, 10, 1.25 * power);
  }

  triggerBump(intensity = 1) {
    this.discPulse = Math.max(this.discPulse, 0.55 + 0.35 * Math.min(1, intensity));
    this.shake = Math.max(this.shake, 0.08 + 0.08 * Math.min(1, intensity));
  }

  triggerStun(x, z) {
    this.triggerImpact(x, z, 1.1);
    this.shake = 0.34;
  }

  triggerLand() {
    if (this.character) this.character.squash = Math.max(this.character.squash, 0.8);
    if (this.playerShadow) this.playerShadow.scale.setScalar(1.15);
  }

  triggerJump() {
    this.emitSparks(this.playerShadow.position.x, TILE_TOP + 0.12, this.playerShadow.position.z, 4, 0.55);
  }

  update(arena, dt, time, demo = false) {
    const t = time + this.timeOffset;

    if (demo) {
      // Gentle idle wobble in the menu so the scene feels alive.
      this.board.rotation.x = Math.sin(t * 0.75) * 0.024;
      this.board.rotation.z = Math.sin(t * 0.6 + this.index * 1.3) * 0.036;
      const d = arena.disc;
      this.discGroup.position.set(d.x, TILE_TOP + 0.14 + Math.sin(t * 2.4) * 0.015, d.z);
      this.discGroup.rotation.y = t * 0.55 + this.index;
      this.discGroup.rotation.x = Math.sin(t * 1.1) * 0.05;
      this.discShadow.position.set(d.x, TILE_TOP + 0.012, d.z);
      const px = Math.sin(t * 0.7 + this.index) * 0.5;
      const pz = 0.75 + Math.cos(t * 0.55 + this.index) * 0.25;
      if (this.character) {
        this.character.group.position.set(px, TILE_TOP, pz);
        animateCharacter(this.character, arena.player, dt, t);
        this.character.group.position.y = TILE_TOP + Math.abs(Math.sin(t * 2.1 + this.index)) * 0.03;
      }
      this.playerShadow.position.set(px, TILE_TOP + 0.014, pz);
      this.playerShadow.scale.setScalar(1);
      this.playerShadowMat.opacity = 0.24;
      this.discShadowMat.opacity = 0.24;
      return;
    }

    const { player, disc, tilt } = arena;
    this.board.rotation.x = tilt.x;
    this.board.rotation.z = tilt.z;

    // Disc.
    this.discPulse = Math.max(0, this.discPulse - dt * 4.5);
    const pulse = Math.sin(this.discPulse * Math.PI) * 0.12;
    this.discGroup.position.set(disc.x, TILE_TOP + 0.14 + pulse * 0.5, disc.z);
    this.discGroup.rotation.set(Math.sin(t * 7) * 0.025, disc.spin, Math.cos(t * 9) * 0.025);
    const ds = 1 + pulse;
    this.discGroup.scale.set(ds, 1 - pulse * 0.8, ds);
    this.discShadow.position.set(disc.x - tilt.z * 0.18, TILE_TOP + 0.012, disc.z + tilt.x * 0.18);
    const discShadowScale = 1 + pulse * 0.2;
    this.discShadow.scale.set(0.68 * discShadowScale, 0.6 * discShadowScale, 1);

    // Player character.
    if (this.character) {
      this.character.group.position.set(player.x, TILE_TOP + player.y, player.z);
      animateCharacter(this.character, player, dt, t);
    }
    this.playerShadow.position.set(player.x, TILE_TOP + 0.014, player.z);
    const airNorm = THREE.MathUtils.clamp(player.y / 1.3, 0, 1);
    this.playerShadow.scale.setScalar(1 - airNorm * 0.32);
    this.playerShadowMat.opacity = 0.24 * (1 - airNorm * 0.45);

    // Tiles.
    for (const tile of this.tiles) {
      if (tile.state === 'flying') {
        tile.t += dt;
        const p = Math.min(1, tile.t / 0.54);
        const lift = 1.15 * p + 2.6 * p * p;
        tile.cover.position.set(
          tile.x + tile.dirX * p * 1.1,
          tile.baseY + lift,
          tile.z + tile.dirZ * p * 1.1,
        );
        tile.cover.rotation.set(tile.spinX * p, 0, tile.spinZ * p);
        const shrink = Math.max(0.02, 1 - p * p * 0.92);
        tile.cover.scale.setScalar(shrink);
        if (p >= 1) {
          tile.cover.visible = false;
          tile.state = 'revealed';
          tile.cover.position.set(tile.x, tile.baseY, tile.z);
          tile.cover.rotation.set(0, 0, 0);
        }
      }
      if (tile.hidden.visible) {
        // Pop-in animation driven by the time since reveal started.
        const age = tile.state === 'flying' ? tile.t : 10;
        const p = Math.min(1, (age + dt) / 0.42);
        const s = 0.25 + 0.75 * easeOutBack(p);
        const popLift = Math.sin(Math.min(1, p) * Math.PI) * 0.13;
        tile.hidden.position.y = tile.baseY + popLift;
        tile.hidden.scale.set(s, 1 + (1 - Math.min(1, p)) * 0.1, s);
      }
    }

    // Sparks.
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      s.vy -= 8.5 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.z += s.rz * dt;
      const k = s.life / s.maxLife;
      s.mesh.scale.setScalar(Math.max(0.05, k * 1.15));
      if (s.mesh.position.y < TILE_TOP + 0.03) {
        s.mesh.position.y = TILE_TOP + 0.03;
        s.vy = Math.abs(s.vy) * 0.35;
      }
    }

    // Short camera shake, decays quickly.
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      this.shakeX = (Math.random() - 0.5) * this.shake * 0.5;
      this.shakeY = (Math.random() - 0.5) * this.shake * 0.45;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }
}
