import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GRID_COLS, GRID_ROWS, TILE_PITCH, TILE_SIZE, tilePosition } from './simulation.js';
import {
  PHOTOS,
  COVER_THEMES,
  getPhotoTexture,
  makeCoverTexture,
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

const FRAME_MARGIN = 0.56;
const COVER_FLIGHT = 0.56;
const MAX_COMBO = 9;
const SPARK_COUNT = 64;
const RING_COUNT = 22;
const FLASH_COUNT = 20;

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.0, ...extra });
}

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

let sharedCoverTextures = null;
let sharedDiscTexture = null;

function ensureTextures() {
  if (!sharedCoverTextures) sharedCoverTextures = [0, 1, 2, 3].map((i) => makeCoverTexture(i));
  if (!sharedDiscTexture) sharedDiscTexture = makeDiscTexture();
}

export class ArenaView {
  constructor(index, cols = GRID_COLS, rows = GRID_ROWS) {
    this.index = index;
    this.cols = cols;
    this.rows = rows;
    this.tileCount = cols * rows;
    this.halfX = (cols * TILE_PITCH) / 2;
    this.halfZ = (rows * TILE_PITCH) / 2;
    this.shellX = this.halfX + FRAME_MARGIN;
    this.shellZ = this.halfZ + FRAME_MARGIN;
    this.layer = index + 1;

    ensureTextures();
    this.photo = PHOTOS[index % PHOTOS.length];
    this.theme = COVER_THEMES[index % COVER_THEMES.length];
    this._matrix = new THREE.Matrix4();
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._scale = new THREE.Vector3();
    this._euler = new THREE.Euler();
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.discPulse = 0;
    this.character = null;
    this.timeOffset = index * 1.37;

    this.completeActive = false;
    this.completeAge = 0;
    this.fireworkTimer = 0;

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
    this.floorPhotoMat = new THREE.MeshStandardMaterial({
      map: getPhotoTexture(index, cols, rows),
      roughness: 0.52,
      metalness: 0,
    });
    this.coverSideMat = std(this.theme.dark, { roughness: 0.6 });
    this.cornerMat = std('#ff8a1f', { roughness: 0.45 });
    this.underlayMat = std('#1c205b', { roughness: 0.8 });
    this.shellMat = std('#c94f2a', {
      roughness: 0.62,
      emissive: new THREE.Color('#ff9d2e'),
      emissiveIntensity: 0,
    });
    this.frameMat = std('#ff9f43', {
      roughness: 0.55,
      emissive: new THREE.Color('#ffe066'),
      emissiveIntensity: 0,
    });
    this.innerLipMat = std('#ffcf7a', {
      roughness: 0.6,
      emissive: new THREE.Color('#fff2b0'),
      emissiveIntensity: 0,
    });

    this.buildBoard();
    this.buildTiles();
    this.buildDisc();
    this.buildShadows();
    this.buildEffects();
    this.applyLayer();
  }

  applyLayer() {
    this.group.traverse((obj) => obj.layers.set(this.layer));
  }

  buildBoard() {
    const board = this.board;
    const sx = this.shellX;
    const sz = this.shellZ;

    // Chunky layered frame that matches the 10x5 / 5x10 grid exactly.
    const shell = new THREE.Mesh(new RoundedBoxGeometry(sx * 2, 0.42, sz * 2, 4, 0.24), this.shellMat);
    shell.position.y = -0.23;
    board.add(shell);

    const frame = new THREE.Mesh(
      new RoundedBoxGeometry((sx - 0.13) * 2, 0.36, (sz - 0.13) * 2, 4, 0.24),
      this.frameMat,
    );
    frame.position.y = 0.02;
    board.add(frame);

    const innerLip = new THREE.Mesh(
      new RoundedBoxGeometry((sx - 0.33) * 2, 0.2, (sz - 0.33) * 2, 3, 0.16),
      this.innerLipMat,
    );
    innerLip.position.y = 0.14;
    board.add(innerLip);

    const underlay = new THREE.Mesh(
      new THREE.BoxGeometry((this.halfX + 0.04) * 2, 0.12, (this.halfZ + 0.04) * 2),
      this.underlayMat,
    );
    underlay.position.y = 0.225;
    board.add(underlay);

    // Funny photo printed on the unlocked floor: it is uncovered tile by tile
    // as the covers fly off, so cleaning a panel reveals the whole picture.
    const photoW = this.cols * TILE_PITCH - 0.02;
    const photoD = this.rows * TILE_PITCH - 0.02;
    this.floorW = photoW;
    this.floorD = photoD;
    const photoFloor = new THREE.Mesh(new THREE.PlaneGeometry(photoW, photoD), this.floorPhotoMat);
    photoFloor.rotation.x = -Math.PI / 2;
    photoFloor.position.y = 0.292;
    photoFloor.renderOrder = 0;
    board.add(photoFloor);

    // Coloured corner bumpers (tinted with the chosen character colour).
    this.cornerCaps = [];
    const capGeo = new RoundedBoxGeometry(0.62, 0.2, 0.62, 3, 0.09);
    for (const dirX of [-1, 1]) {
      for (const dirZ of [-1, 1]) {
        const cap = new THREE.Mesh(capGeo, this.cornerMat);
        cap.position.set(dirX * (sx - 0.36), 0.24, dirZ * (sz - 0.36));
        board.add(cap);
        this.cornerCaps.push(cap);
      }
    }

    // Front star badge (long side on landscape panels, short side on portrait).
    const badgeX = this.cols < this.rows ? 0 : 0;
    const badgeZ = this.cols < this.rows ? 0 : sz - 0.02;
    const badgeGeo = new THREE.ExtrudeGeometry(makeStarShape(0.24, 0.11), { depth: 0.08, bevelEnabled: false });
    const badge = new THREE.Mesh(
      badgeGeo,
      std('#ffe066', { roughness: 0.35, emissive: '#ffae00', emissiveIntensity: 0.2 }),
    );
    if (this.cols < this.rows) {
      // Portrait panel: show the badge at the near/front short edge.
      badge.position.set(0, 0.02, sz - 0.02);
      badge.rotation.set(0, 0, 0);
    } else {
      badge.position.set(badgeX, 0.02, badgeZ);
    }
    board.add(badge);

    // Fulcrum ball under the centre. Mostly hidden, but peeks out as the frame tilts.
    const pivot = new THREE.Mesh(
      new THREE.SphereGeometry(0.64, 24, 16),
      std('#ffc233', { roughness: 0.3, metalness: 0.1 }),
    );
    pivot.position.y = -0.76;
    board.add(pivot);
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 1.0, 0.24, 24),
      std('#8a3a20', { roughness: 0.6 }),
    );
    collar.position.y = -0.38;
    board.add(collar);
  }

  buildTiles() {
    this.tiles = [];
    const N = this.tileCount;
    const coverW = TILE_PITCH - 0.02;
    const coverY = TILE_TOP - 0.05;
    // The top plane is baked slightly above its body box so both instanced
    // meshes share exactly the same transform matrix.
    const coverTopGeo = new THREE.PlaneGeometry(coverW, coverW).rotateX(-Math.PI / 2).translate(0, 0.052, 0);
    const coverBodyGeo = new THREE.BoxGeometry(coverW, 0.1, coverW);

    const makeInstanced = (geo, mat) => {
      const mesh = new THREE.InstancedMesh(geo, mat, N);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.board.add(mesh);
      return mesh;
    };

    // Two instanced draws per board: the covers are the only tile geometry
    // because the funny photo is a single plane printed on the floor below.
    this.coverTops = makeInstanced(coverTopGeo, this.coverTopMat);
    this.coverBodies = makeInstanced(coverBodyGeo, this.coverSideMat);

    for (let i = 0; i < N; i++) {
      const t = tilePosition(i, this.cols, this.rows);
      this.tiles.push({
        index: i,
        x: t.x,
        z: t.z,
        baseY: coverY,
        state: 'hidden',
        t: 0,
        dirX: 0,
        dirZ: 0,
        spinX: 0,
        spinZ: 0,
      });
    }
    this.syncTileInstances();
  }

  /** Composes the shared matrix for one cover's top plane + body pair. */
  setInstancePair(topMesh, bodyMesh, index, x, y, z, rx, ry, rz, sx, sy, sz) {
    this._pos.set(x, y, z);
    this._euler.set(rx, ry, rz);
    this._quat.setFromEuler(this._euler);
    this._scale.set(sx, sy, sz);
    this._matrix.compose(this._pos, this._quat, this._scale);
    topMesh.setMatrixAt(index, this._matrix);
    bodyMesh.setMatrixAt(index, this._matrix);
  }

  /** Writes every cover transform; cheap for 50 tiles. */
  syncTileInstances() {
    for (const tile of this.tiles) {
      // Cover: intact while hidden, tumbling away while flying, gone afterwards.
      if (tile.state === 'hidden') {
        this.setInstancePair(this.coverTops, this.coverBodies, tile.index, tile.x, tile.baseY, tile.z, 0, 0, 0, 1, 1, 1);
      } else if (tile.state === 'flying') {
        const p = Math.min(1, tile.t / COVER_FLIGHT);
        const shrink = p < 0.44 ? 1 + p * 0.18 : Math.max(0.02, 1 - Math.pow((p - 0.44) / 0.56, 2) * 0.98);
        this.setInstancePair(
          this.coverTops,
          this.coverBodies,
          tile.index,
          tile.x + tile.dirX * p * 1.25,
          tile.baseY + 1.25 * p + 2.15 * p * p,
          tile.z + tile.dirZ * p * 1.25,
          tile.spinX * p,
          0,
          tile.spinZ * p,
          shrink,
          shrink,
          shrink,
        );
      } else {
        this.setInstancePair(this.coverTops, this.coverBodies, tile.index, tile.x, tile.baseY, tile.z, 0, 0, 0, 0.0001, 0.0001, 0.0001);
      }
    }
    this.coverTops.instanceMatrix.needsUpdate = true;
    this.coverBodies.instanceMatrix.needsUpdate = true;
  }

  buildDisc() {
    this.discGroup = new THREE.Group();
    this.discGroup.position.set(-TILE_PITCH * 1.5, TILE_TOP + 0.14, TILE_PITCH * 0.5);
    this.board.add(this.discGroup);

    const sideMat = std('#ffc233', { roughness: 0.3, metalness: 0.15 });
    const topMat = new THREE.MeshStandardMaterial({ map: sharedDiscTexture, roughness: 0.36, metalness: 0.0 });
    const bottomMat = std('#a81148', { roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.24, 36), [sideMat, topMat, bottomMat]);
    this.discGroup.add(body);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.49, 0.056, 12, 40),
      std('#ffd95e', { roughness: 0.3, metalness: 0.15 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.08;
    this.discGroup.add(rim);

    const base = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.062, 10, 36),
      std('#d42a6c', { roughness: 0.45 }),
    );
    base.rotation.x = Math.PI / 2;
    base.position.y = -0.095;
    this.discGroup.add(base);
  }

  buildShadows() {
    const discShadowMat = new THREE.MeshBasicMaterial({
      color: '#0c1640',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.discShadowMat = discShadowMat;
    this.discShadow = new THREE.Mesh(new THREE.CircleGeometry(1, 26), discShadowMat);
    this.discShadow.rotation.x = -Math.PI / 2;
    this.discShadow.position.y = TILE_TOP + 0.012;
    this.discShadow.scale.set(0.6, 0.56, 1);
    this.board.add(this.discShadow);

    this.playerShadowMat = new THREE.MeshBasicMaterial({
      color: '#0c1640',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.playerShadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 22), this.playerShadowMat);
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.position.y = TILE_TOP + 0.014;
    this.board.add(this.playerShadow);
  }

  buildEffects() {
    // Sparkles.
    this.sparks = [];
    const geo = new THREE.OctahedronGeometry(0.085, 0);
    const colors = ['#ffe14d', '#ffffff', '#ff8fb1', '#7fe3ef', '#ffb703', this.theme.light];
    const mats = colors.map((c) => std(c, { roughness: 0.3, emissive: c, emissiveIntensity: 0.45 }));
    for (let i = 0; i < SPARK_COUNT; i++) {
      const mesh = new THREE.Mesh(geo, mats[i % mats.length]);
      mesh.visible = false;
      this.board.add(mesh);
      this.sparks.push({ mesh, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, baseScale: 1 });
    }

    // Expanding flat rings for tile pops and the panel-clear shockwave.
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.4, 0.58, 36);
    for (let i = 0; i < RING_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#fff2a8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = TILE_TOP + 0.11;
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.board.add(mesh);
      this.rings.push({ mesh, mat, life: 0, maxLife: 0.5, startScale: 0.5, endScale: 2, startOpacity: 0.9 });
    }

    // Quick additive flashes that pop over each tile as its cover flies away.
    this.flashes = [];
    const flashGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < FLASH_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#fff2a8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(flashGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = TILE_TOP + 0.016;
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.board.add(mesh);
      this.flashes.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.36,
        sizeX: TILE_SIZE,
        sizeY: TILE_SIZE,
        startOpacity: 0.9,
      });
    }
  }

  emitFlash(x, z, { sizeX = TILE_SIZE, sizeY = TILE_SIZE, life = 0.36, color = '#fff2a8', opacity = 0.9 } = {}) {
    for (const flash of this.flashes) {
      if (flash.life > 0) continue;
      flash.life = life;
      flash.maxLife = life;
      flash.sizeX = sizeX;
      flash.sizeY = sizeY;
      flash.startOpacity = opacity;
      flash.mat.color.set(color);
      flash.mat.opacity = opacity;
      flash.mesh.position.set(x, TILE_TOP + 0.016, z);
      flash.mesh.scale.set(sizeX * 0.82, sizeY * 0.82, 1);
      flash.mesh.visible = true;
      return;
    }
  }

  emitSparks(x, y, z, count = 7, power = 1) {
    let emitted = 0;
    for (const s of this.sparks) {
      if (s.life > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const speed = (1.0 + Math.random() * 2.1) * power;
      s.life = 0.45 + Math.random() * 0.42;
      s.maxLife = s.life;
      s.vx = Math.cos(a) * speed;
      s.vz = Math.sin(a) * speed;
      s.vy = 2.2 + Math.random() * 2.8 * power;
      s.rx = (Math.random() - 0.5) * 12;
      s.rz = (Math.random() - 0.5) * 12;
      s.baseScale = 0.7 + Math.random() * 0.7;
      s.mesh.position.set(x, y, z);
      s.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      s.mesh.scale.setScalar(s.baseScale);
      s.mesh.visible = true;
      emitted += 1;
      if (emitted >= count) break;
    }
  }

  emitRing(x, z, { life = 0.5, startScale = 0.5, endScale = 2, color = '#fff2a8', opacity = 0.9 } = {}) {
    for (const ring of this.rings) {
      if (ring.life > 0) continue;
      ring.life = life;
      ring.maxLife = life;
      ring.startScale = startScale;
      ring.endScale = endScale;
      ring.startOpacity = opacity;
      ring.mat.color.set(color);
      ring.mat.opacity = opacity;
      ring.mesh.position.set(x, TILE_TOP + 0.11, z);
      ring.mesh.scale.setScalar(startScale);
      ring.mesh.visible = true;
      return;
    }
  }

  setCharacter(id) {
    if (this.character) {
      disposeCharacter(this.character);
      this.character = null;
    }
    if (!id) return;
    const ch = createCharacter(id);
    this.character = ch;
    this.board.add(ch.group);
    ch.group.traverse((obj) => obj.layers.set(this.layer));
    const meta = CHARACTER_BY_ID[id] || ch.meta;
    this.cornerMat.color.set(meta.color);
    ch.group.position.set(0, TILE_TOP, 0.7);
  }

  dispose() {
    if (this.character) {
      disposeCharacter(this.character);
      this.character = null;
    }
    this.group.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose?.();
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of materials) m?.dispose?.();
      }
    });
    this.group.parent?.remove(this.group);
  }

  reset() {
    for (const tile of this.tiles) {
      tile.state = 'hidden';
      tile.t = 0;
    }
    this.syncTileInstances();
    for (const s of this.sparks) {
      s.life = 0;
      s.mesh.visible = false;
    }
    for (const ring of this.rings) {
      ring.life = 0;
      ring.mesh.visible = false;
      ring.mat.opacity = 0;
    }
    for (const flash of this.flashes) {
      flash.life = 0;
      flash.mesh.visible = false;
      flash.mat.opacity = 0;
    }
    this.discPulse = 0;
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.completeActive = false;
    this.completeAge = 0;
    this.fireworkTimer = 0;
    this.board.position.set(0, 0, 0);
    this.board.rotation.set(0, 0, 0);
    this.shellMat.emissiveIntensity = 0;
    this.frameMat.emissiveIntensity = 0;
    this.innerLipMat.emissiveIntensity = 0;
    if (this.character) {
      this.character.squash = 0;
      this.character.group.position.set(0, TILE_TOP, 0.7);
      this.character.group.rotation.set(0, 0, 0);
    }
  }

  triggerReveal(tileIndex, arena, combo = 1) {
    const tile = this.tiles[tileIndex];
    if (!tile || tile.state !== 'hidden') return;
    const level = Math.max(1, Math.min(MAX_COMBO, combo));
    tile.state = 'flying';
    tile.t = 0;
    const cx = tile.x;
    const cz = tile.z;
    const dx = cx === 0 ? (Math.random() - 0.5) * 2 : Math.sign(cx) * 0.4 + (Math.random() - 0.5);
    const dz = cz === 0 ? (Math.random() - 0.5) * 2 : Math.sign(cz) * 0.4 + (Math.random() - 0.5);
    const dl = Math.hypot(dx, dz) || 1;
    tile.dirX = (dx / dl) * (0.8 + Math.random() * 0.7);
    tile.dirZ = (dz / dl) * (0.8 + Math.random() * 0.7);
    tile.spinX = (Math.random() < 0.5 ? -1 : 1) * (2.5 + Math.random() * 2.6);
    tile.spinZ = (Math.random() < 0.5 ? -1 : 1) * (2.5 + Math.random() * 2.6);

    // Juicier every time: combos add sparkles, a bigger ring, a brighter pop.
    const sparkCount = 7 + Math.min(8, level) * 2;
    this.emitFlash(tile.x, tile.z, {
      sizeX: TILE_SIZE,
      sizeY: TILE_SIZE,
      life: 0.34 + Math.min(3, level - 1) * 0.03,
      color: level >= 4 ? '#ffe14d' : this.theme.light,
      opacity: 0.62 + Math.min(4, level - 1) * 0.07,
    });
    this.emitSparks(tile.x, TILE_TOP + 0.3, tile.z, sparkCount, 0.95 + Math.min(5, level - 1) * 0.08);
    this.emitRing(tile.x, tile.z, {
      life: 0.44 + Math.min(4, level - 1) * 0.03,
      startScale: 0.45,
      endScale: 1.25 + Math.min(6, level - 1) * 0.18,
      color: level >= 4 ? '#ffe14d' : this.theme.light,
      opacity: 0.92,
    });
    this.shake = Math.max(this.shake, 0.028 + Math.min(6, level - 1) * 0.009);
    void arena;
  }

  triggerComplete() {
    if (this.completeActive) return;
    this.completeActive = true;
    this.completeAge = 0;
    this.fireworkTimer = 0;
    this.shake = Math.max(this.shake, 0.56);
    const reach = Math.max(this.halfX, this.halfZ);
    // Golden flash over the freshly revealed funny photo.
    this.emitFlash(0, 0, {
      sizeX: this.floorW,
      sizeY: this.floorD,
      life: 0.85,
      color: '#ffe98a',
      opacity: 0.6,
    });
    this.emitRing(0, 0, { life: 1.15, startScale: 0.9, endScale: reach * 2.1, color: '#ffe14d', opacity: 1 });
    this.emitRing(0, 0, { life: 1.45, startScale: 0.4, endScale: reach * 2.7, color: this.theme.light, opacity: 0.85 });
    this.emitRing(0, 0, { life: 1.8, startScale: 0.3, endScale: reach * 3.2, color: '#ffffff', opacity: 0.55 });
    for (let i = 0; i < 12; i++) {
      const fx = (Math.random() - 0.5) * this.halfX * 1.7;
      const fz = (Math.random() - 0.5) * this.halfZ * 1.7;
      this.emitSparks(fx, TILE_TOP + 0.3, fz, 14, 1.55);
    }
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

    // Panel-clear celebration: golden frame pulse, a little hop and fireworks.
    if (this.completeActive) {
      this.completeAge += dt;
      this.fireworkTimer -= dt;
      if (this.completeAge < 1.9 && this.fireworkTimer <= 0) {
        this.fireworkTimer = 0.12;
        const fx = (Math.random() - 0.5) * this.halfX * 1.75;
        const fz = (Math.random() - 0.5) * this.halfZ * 1.75;
        this.emitSparks(fx, TILE_TOP + 0.35, fz, 10, 1.45);
        if (Math.random() < 0.45) {
          this.emitRing(fx, fz, {
            life: 0.6,
            startScale: 0.35,
            endScale: 1.9,
            color: Math.random() < 0.5 ? '#ffe14d' : this.theme.light,
            opacity: 0.85,
          });
        }
      }
      const fade = Math.max(0, 1 - this.completeAge / 2.3);
      const pulse = 0.5 + 0.5 * Math.sin(this.completeAge * 14);
      this.frameMat.emissiveIntensity = fade * (0.28 + pulse * 0.6);
      this.innerLipMat.emissiveIntensity = fade * (0.18 + pulse * 0.4);
      this.shellMat.emissiveIntensity = fade * (0.1 + pulse * 0.25);
      const hopT = Math.min(1, this.completeAge / 0.46);
      const settleT = Math.min(1, Math.max(0, (this.completeAge - 0.46) / 0.9));
      this.board.position.y = Math.sin(hopT * Math.PI) * 0.22 + Math.sin(settleT * Math.PI) * 0.06;
      if (this.completeAge >= 2.4) {
        this.completeActive = false;
        this.board.position.y = 0;
        this.frameMat.emissiveIntensity = 0;
        this.innerLipMat.emissiveIntensity = 0;
        this.shellMat.emissiveIntensity = 0;
      }
    }

    // Disc.
    this.discPulse = Math.max(0, this.discPulse - dt * 4.5);
    const pulse = Math.sin(this.discPulse * Math.PI) * 0.12;
    this.discGroup.position.set(disc.x, TILE_TOP + 0.14 + pulse * 0.5, disc.z);
    this.discGroup.rotation.set(Math.sin(t * 7) * 0.025, disc.spin, Math.cos(t * 9) * 0.025);
    const ds = 1 + pulse;
    this.discGroup.scale.set(ds, 1 - pulse * 0.8, ds);
    this.discShadow.position.set(disc.x - tilt.z * 0.18, TILE_TOP + 0.012, disc.z + tilt.x * 0.18);
    const discShadowScale = 1 + pulse * 0.2;
    this.discShadow.scale.set(0.62 * discShadowScale, 0.56 * discShadowScale, 1);

    // Player character.
    if (this.character) {
      this.character.group.position.set(player.x, TILE_TOP + player.y, player.z);
      animateCharacter(this.character, player, dt, t);
    }
    this.playerShadow.position.set(player.x, TILE_TOP + 0.014, player.z);
    const airNorm = THREE.MathUtils.clamp(player.y / 1.3, 0, 1);
    this.playerShadow.scale.setScalar(1 - airNorm * 0.32);
    this.playerShadowMat.opacity = 0.24 * (1 - airNorm * 0.45);

    // Tiles: covers fly off and uncover the funny photo underneath.
    for (const tile of this.tiles) {
      if (tile.state === 'flying') {
        tile.t += dt;
        if (tile.t >= COVER_FLIGHT) tile.state = 'revealed';
      }
    }
    this.syncTileInstances();

    // Additive tile flashes.
    for (const flash of this.flashes) {
      if (flash.life <= 0) continue;
      flash.life -= dt;
      if (flash.life <= 0) {
        flash.mesh.visible = false;
        flash.mat.opacity = 0;
        continue;
      }
      const p = 1 - flash.life / flash.maxLife;
      const grow = 0.82 + 0.42 * easeOutCubic(p);
      flash.mesh.scale.set(flash.sizeX * grow, flash.sizeY * grow, 1);
      flash.mat.opacity = flash.startOpacity * Math.pow(1 - p, 2);
    }

    // Sparkles.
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
      s.mesh.scale.setScalar(Math.max(0.05, k * s.baseScale * 1.15));
      if (s.mesh.position.y < TILE_TOP + 0.03) {
        s.mesh.position.y = TILE_TOP + 0.03;
        s.vy = Math.abs(s.vy) * 0.35;
      }
    }

    // Expanding rings.
    for (const ring of this.rings) {
      if (ring.life <= 0) continue;
      ring.life -= dt;
      if (ring.life <= 0) {
        ring.mesh.visible = false;
        ring.mat.opacity = 0;
        continue;
      }
      const p = 1 - ring.life / ring.maxLife;
      const scale = ring.startScale + (ring.endScale - ring.startScale) * easeOutCubic(p);
      ring.mesh.scale.setScalar(scale);
      ring.mat.opacity = ring.startOpacity * (1 - p) * (1 - p * 0.25);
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
