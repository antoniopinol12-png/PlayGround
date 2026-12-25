import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeStarShape } from './art.js';

export const CHARACTERS = [
  {
    id: 'toby',
    name: 'Toby',
    species: 'Zorro',
    color: '#ff8a1f',
    dark: '#c95b00',
    light: '#fff1dc',
    accent: '#ffd43b',
    textOn: '#3a1c00',
    blurb: 'Zorro chispa',
  },
  {
    id: 'lumi',
    name: 'Lumi',
    species: 'Coneja',
    color: '#ff6fae',
    dark: '#c93b82',
    light: '#ffe3f0',
    accent: '#ffd43b',
    textOn: '#46122f',
    blurb: 'Coneja saltarina',
  },
  {
    id: 'blu',
    name: 'Blu',
    species: 'Búho',
    color: '#35b9ff',
    dark: '#1682cf',
    light: '#effaff',
    accent: '#ffb703',
    textOn: '#082f4d',
    blurb: 'Búho aviador',
  },
  {
    id: 'nori',
    name: 'Nori',
    species: 'Dino',
    color: '#5ed15b',
    dark: '#2c9a50',
    light: '#f1ffbd',
    accent: '#ffb703',
    textOn: '#103a16',
    blurb: 'Dino divertido',
  },
];

export const CHARACTER_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

export function avatarSvg(id, size = 64) {
  const c = CHARACTER_BY_ID[id];
  const common = `viewBox="0 0 64 64" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"`;
  const eyes = `
    <ellipse cx="24.5" cy="35" rx="4.4" ry="5.2" fill="#fff"/>
    <ellipse cx="39.5" cy="35" rx="4.4" ry="5.2" fill="#fff"/>
    <circle cx="25" cy="35.5" r="2.6" fill="#1d1747"/>
    <circle cx="39" cy="35.5" r="2.6" fill="#1d1747"/>
    <circle cx="24" cy="34.2" r="0.9" fill="#fff"/>
    <circle cx="38" cy="34.2" r="0.9" fill="#fff"/>
    <ellipse cx="17.5" cy="41" rx="3.4" ry="2" fill="#ff6f9c" opacity=".65"/>
    <ellipse cx="46.5" cy="41" rx="3.4" ry="2" fill="#ff6f9c" opacity=".65"/>`;
  if (id === 'toby') {
    return `<svg ${common}>
      <path d="M12 25 L13 6 L28 18 Z" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M52 25 L51 6 L36 18 Z" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M15 20 L15.5 11 L24 18 Z" fill="${c.light}"/>
      <path d="M49 20 L48.5 11 L40 18 Z" fill="${c.light}"/>
      <circle cx="32" cy="35" r="20" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5"/>
      <ellipse cx="32" cy="44" rx="12.5" ry="8.5" fill="${c.light}"/>
      ${eyes}
      <ellipse cx="32" cy="40" rx="3.2" ry="2.3" fill="#2a1640"/>
    </svg>`;
  }
  if (id === 'lumi') {
    return `<svg ${common}>
      <rect x="17" y="3" width="11" height="28" rx="5.5" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5" transform="rotate(-8 22 17)"/>
      <rect x="36" y="3" width="11" height="28" rx="5.5" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5" transform="rotate(8 42 17)"/>
      <rect x="20.5" y="8" width="4.5" height="18" rx="2.2" fill="${c.light}" transform="rotate(-8 22 17)"/>
      <rect x="39.5" y="8" width="4.5" height="18" rx="2.2" fill="${c.light}" transform="rotate(8 42 17)"/>
      <circle cx="32" cy="37" r="19.5" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5"/>
      ${eyes}
      <ellipse cx="32" cy="42.5" rx="6.5" ry="4.5" fill="${c.light}"/>
      <ellipse cx="32" cy="40.5" rx="2.6" ry="1.9" fill="#a3265f"/>
      <path d="M32 43 V47 M29 46 H35" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>
      <path d="M12 23 l3.2 6.5 7 .8 -5.2 4.8 1.4 6.9 -6.4 -3.5 -6.4 3.5 1.4 -6.9 -5.2 -4.8 7 -.8z" fill="${c.accent}" stroke="#8d5a00" stroke-width="1.6" stroke-linejoin="round" transform="translate(5 -6) scale(.8)"/>
    </svg>`;
  }
  if (id === 'blu') {
    return `<svg ${common}>
      <path d="M13 23 L11 9 L25 18 Z" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M51 23 L53 9 L39 18 Z" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="32" cy="36" r="20" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5"/>
      <circle cx="24.5" cy="34" r="9" fill="${c.light}"/>
      <circle cx="39.5" cy="34" r="9" fill="${c.light}"/>
      <circle cx="25.5" cy="34.5" r="3.4" fill="#1d1747"/>
      <circle cx="38.5" cy="34.5" r="3.4" fill="#1d1747"/>
      <circle cx="24.5" cy="33.2" r="1.2" fill="#fff"/>
      <circle cx="37.5" cy="33.2" r="1.2" fill="#fff"/>
      <path d="M32 37 L26.5 41 L37.5 41 Z" fill="${c.accent}" stroke="#a35a00" stroke-width="2" stroke-linejoin="round"/>
      <path d="M27 46 Q32 49 37 46" fill="none" stroke="#8a4a00" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg ${common}>
    <path d="M18 22 L22 10 L28 19 Z" fill="#ffb703" stroke="#a35a00" stroke-width="2" stroke-linejoin="round"/>
    <path d="M46 22 L42 10 L36 19 Z" fill="#ffb703" stroke="#a35a00" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="32" cy="34" r="20" fill="${c.color}" stroke="${c.dark}" stroke-width="2.5"/>
    <ellipse cx="32" cy="43" rx="14" ry="9.5" fill="${c.light}"/>
    ${eyes}
    <circle cx="27.5" cy="40.5" r="1.4" fill="${c.dark}"/>
    <circle cx="36.5" cy="40.5" r="1.4" fill="${c.dark}"/>
    <path d="M26 45.5 Q32 49 38 45.5" fill="none" stroke="${c.dark}" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

// ---------------------------------------------------------------------------
// 3D characters built entirely from primitives (no external models).
// ---------------------------------------------------------------------------

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.0, ...extra });
}

function createBuilder() {
  const unitSphere = new THREE.SphereGeometry(1, 22, 16);
  const smallSphere = new THREE.SphereGeometry(1, 14, 10);

  function ball(parent, material, x, y, z, sx = 1, sy = 1, sz = 1, geo = unitSphere) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  }

  function capsule(parent, material, radius, length, x, y, z, geo) {
    const g = geo || new THREE.CapsuleGeometry(radius, length, 6, 14);
    const m = new THREE.Mesh(g, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function roundBox(parent, material, w, h, d, r, x, y, z) {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  return { unitSphere, smallSphere, ball, capsule, roundBox };
}

const FACE_Y = 0.04;

function addFace(B, head, mats, opts = {}) {
  const eyeX = opts.eyeX ?? 0.155;
  const eyeY = opts.eyeY ?? FACE_Y;
  const eyeZ = opts.eyeZ ?? 0.36;
  const eyeScale = opts.eyeScale ?? 1;
  const eyes = [];
  const eyeWhiteMat = std('#ffffff', { roughness: 0.35 });
  const pupilMat = std('#211747', { roughness: 0.3 });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (const side of [-1, 1]) {
    B.ball(head, eyeWhiteMat, side * eyeX, eyeY, eyeZ, 0.112 * eyeScale, 0.132 * eyeScale, 0.062 * eyeScale);
    B.ball(head, pupilMat, side * eyeX, eyeY - 0.004, eyeZ + 0.055, 0.06 * eyeScale, 0.076 * eyeScale, 0.04 * eyeScale);
    B.ball(head, glintMat, side * eyeX - 0.018, eyeY + 0.032, eyeZ + 0.088, 0.022 * eyeScale, 0.025 * eyeScale, 0.018 * eyeScale, B.smallSphere);
    eyes.push(side);
  }
  const cheekMat = std('#ff86a6', { roughness: 0.8 });
  B.ball(head, cheekMat, -0.285, FACE_Y - 0.115, 0.322, 0.085, 0.055, 0.03, B.smallSphere);
  B.ball(head, cheekMat, 0.285, FACE_Y - 0.115, 0.322, 0.085, 0.055, 0.03, B.smallSphere);
  void mats;
  return eyes;
}

export function createCharacter(id) {
  const meta = CHARACTER_BY_ID[id] || CHARACTERS[0];
  const B = createBuilder();
  const root = new THREE.Group();
  root.name = `char-${id}`;
  const rig = new THREE.Group();
  root.add(rig);

  const mats = {
    body: std(meta.color),
    bodyDark: std(meta.dark),
    light: std(meta.light),
    accent: std(meta.accent),
    shoe: std(id === 'toby' ? '#3d2c8d' : id === 'lumi' ? '#6b2d8f' : id === 'blu' ? '#ff9f1c' : '#ff6b5e'),
    dark: std('#2a1650'),
    white: std('#ffffff', { roughness: 0.35 }),
    pink: std('#ff8fb1'),
    orange: std('#ffb703'),
  };

  // --- Body, legs, arms -----------------------------------------------------
  const body = B.ball(rig, mats.body, 0, 0.74, 0, 0.46, 0.5, 0.4);
  body.name = 'body';
  B.ball(rig, mats.light, 0, 0.69, 0.275, 0.29, 0.33, 0.14);

  const legGeo = new THREE.CapsuleGeometry(0.1, 0.16, 5, 12);
  const shoeGeo = new RoundedBoxGeometry(0.23, 0.15, 0.35, 3, 0.07);
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.2, 0.35, 0);
    B.capsule(leg, mats.bodyDark, 0.1, 0.16, 0, -0.13, 0, legGeo);
    const shoe = new THREE.Mesh(shoeGeo, mats.shoe);
    shoe.position.set(0, -0.275, 0.065);
    leg.add(shoe);
    rig.add(leg);
    legs.push(leg);
  }

  const armGeo = new THREE.CapsuleGeometry(0.095, 0.24, 5, 12);
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.42, 0.9, 0.02);
    B.capsule(arm, mats.body, 0.095, 0.24, 0, -0.2, 0, armGeo);
    B.ball(arm, mats.bodyDark, 0, -0.38, 0.01, 0.105, 0.1, 0.105, B.smallSphere);
    arm.rotation.z = side * 0.5;
    rig.add(arm);
    arms.push(arm);
  }
  const armL = arms[0];
  const armR = arms[1];

  // --- Head -----------------------------------------------------------------
  const head = new THREE.Group();
  head.position.set(0, 1.19, 0);
  rig.add(head);
  const headBall = B.ball(head, mats.body, 0, 0, 0, 0.43, 0.415, 0.41);
  headBall.name = 'head';

  let tail = null;
  let wings = null;

  if (id === 'toby') {
    // Pointy fox ears.
    const earGeo = new THREE.ConeGeometry(0.18, 0.42, 18);
    const innerEarGeo = new THREE.ConeGeometry(0.095, 0.25, 14);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, mats.body);
      ear.position.set(side * 0.26, 0.38, -0.02);
      ear.rotation.z = -side * 0.22;
      head.add(ear);
      const inner = new THREE.Mesh(innerEarGeo, mats.light);
      inner.position.set(side * 0.25, 0.365, 0.075);
      inner.rotation.z = -side * 0.22;
      head.add(inner);
      B.ball(head, mats.dark, side * 0.32, 0.555, -0.02, 0.055, 0.07, 0.055, B.smallSphere);
    }
    addFace(B, head, mats);
    // White muzzle and dark nose.
    B.ball(head, mats.light, -0.078, -0.105, 0.36, 0.135, 0.1, 0.1);
    B.ball(head, mats.light, 0.078, -0.105, 0.36, 0.135, 0.1, 0.1);
    B.ball(head, mats.dark, 0, -0.075, 0.47, 0.07, 0.052, 0.055, B.smallSphere);
    // Bushy tail peeking out on the left.
    tail = new THREE.Group();
    tail.position.set(-0.35, 0.6, -0.22);
    B.ball(tail, mats.body, -0.08, 0.02, -0.03, 0.2, 0.2, 0.19);
    B.ball(tail, mats.body, -0.24, 0.17, -0.07, 0.18, 0.18, 0.17);
    B.ball(tail, mats.light, -0.35, 0.32, -0.09, 0.115, 0.115, 0.11);
    tail.rotation.z = 0.15;
    rig.add(tail);
  } else if (id === 'lumi') {
    // Tall bunny ears.
    const earGeo = new THREE.CapsuleGeometry(0.095, 0.3, 6, 14);
    const innerGeo = new THREE.CapsuleGeometry(0.05, 0.23, 5, 10);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.17, 0.3, -0.02);
      ear.rotation.z = -side * 0.16;
      B.capsule(ear, mats.body, 0.095, 0.3, 0, 0.2, 0, earGeo);
      B.capsule(ear, mats.pink, 0.05, 0.23, 0, 0.21, 0.075, innerGeo);
      head.add(ear);
    }
    addFace(B, head, mats);
    B.ball(head, mats.light, 0, -0.105, 0.365, 0.18, 0.12, 0.09);
    B.ball(head, mats.pink, 0, -0.06, 0.455, 0.05, 0.036, 0.04, B.smallSphere);
    // Two little teeth.
    const toothMat = std('#ffffff', { roughness: 0.3 });
    B.roundBox(head, toothMat, 0.045, 0.055, 0.025, 0.012, -0.027, -0.185, 0.425);
    B.roundBox(head, toothMat, 0.045, 0.055, 0.025, 0.012, 0.027, -0.185, 0.425);
    // Yellow star hair clip.
    const clipGeo = new THREE.ExtrudeGeometry(makeStarShape(0.12, 0.055), { depth: 0.035, bevelEnabled: false });
    const clip = new THREE.Mesh(clipGeo, mats.accent);
    clip.position.set(-0.27, 0.32, 0.24);
    clip.rotation.z = 0.25;
    head.add(clip);
    // Cotton tail.
    tail = new THREE.Group();
    tail.position.set(0.36, 0.62, -0.22);
    B.ball(tail, mats.light, 0, 0, 0, 0.14, 0.14, 0.14);
    rig.add(tail);
  } else if (id === 'blu') {
    // Owl tufts.
    const tuftGeo = new THREE.ConeGeometry(0.14, 0.28, 16);
    for (const side of [-1, 1]) {
      const tuft = new THREE.Mesh(tuftGeo, mats.bodyDark);
      tuft.position.set(side * 0.27, 0.35, -0.01);
      tuft.rotation.z = -side * 0.25;
      head.add(tuft);
      B.ball(head, mats.body, side * 0.31, 0.46, -0.01, 0.06, 0.08, 0.06, B.smallSphere);
    }
    // Little crest.
    const crestGeo = new THREE.ConeGeometry(0.075, 0.2, 12);
    for (let i = -1; i <= 1; i++) {
      const crest = new THREE.Mesh(crestGeo, mats.bodyDark);
      crest.position.set(i * 0.09, 0.45, 0.02);
      crest.rotation.z = -i * 0.35;
      head.add(crest);
    }
    // Big owl eye patches.
    for (const side of [-1, 1]) {
      B.ball(head, mats.white, side * 0.155, 0.045, 0.34, 0.175, 0.18, 0.06);
    }
    addFace(B, head, mats, { eyeScale: 1.04, eyeZ: 0.385 });
    // Beak.
    const beakGeo = new THREE.ConeGeometry(0.095, 0.22, 16);
    const beak = new THREE.Mesh(beakGeo, mats.orange);
    beak.position.set(0, -0.095, 0.47);
    beak.rotation.x = Math.PI / 2;
    head.add(beak);
    B.ball(head, mats.orange, 0, -0.16, 0.42, 0.07, 0.045, 0.06, B.smallSphere);
    // Wings replace the arms on this character.
    rig.remove(armL);
    rig.remove(armR);
    wings = [];
    const wingGeo = new THREE.SphereGeometry(1, 18, 12);
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.43, 0.9, 0);
      const feather = new THREE.Mesh(wingGeo, mats.bodyDark);
      feather.position.set(0, -0.21, 0);
      feather.scale.set(0.12, 0.31, 0.24);
      wing.add(feather);
      wing.rotation.z = side * 0.32;
      rig.add(wing);
      wings.push(wing);
    }
    // White chest fluff.
    B.ball(rig, mats.white, 0, 0.66, 0.295, 0.31, 0.36, 0.15);
    tail = new THREE.Group();
    tail.position.set(0, 0.52, -0.35);
    for (const i of [-1, 0, 1]) {
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 10), mats.bodyDark);
      feather.position.set(i * 0.16, 0, -0.08);
      feather.rotation.x = -1.15;
      feather.rotation.z = -i * 0.25;
      tail.add(feather);
    }
    rig.add(tail);
  } else {
    // Nori the dino.
    addFace(B, head, mats, { eyeX: 0.165, eyeY: 0.085, eyeZ: 0.365 });
    // Snout.
    B.ball(head, mats.body, 0, -0.105, 0.36, 0.275, 0.18, 0.18);
    B.ball(head, mats.light, 0, -0.165, 0.385, 0.225, 0.105, 0.16);
    B.ball(head, mats.bodyDark, -0.075, -0.075, 0.52, 0.03, 0.025, 0.025, B.smallSphere);
    B.ball(head, mats.bodyDark, 0.075, -0.075, 0.52, 0.03, 0.025, 0.025, B.smallSphere);
    // Smile.
    const smileMat = new THREE.MeshBasicMaterial({ color: '#1c5e32' });
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 16, Math.PI), smileMat);
    smile.position.set(0, -0.16, 0.535);
    smile.rotation.z = Math.PI;
    head.add(smile);
    // Tiny cream horns.
    const hornGeo = new THREE.ConeGeometry(0.06, 0.19, 12);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(hornGeo, mats.light);
      horn.position.set(side * 0.27, 0.34, 0.06);
      horn.rotation.z = -side * 0.38;
      head.add(horn);
    }
    // Back spikes.
    const spikeGeo = new THREE.ConeGeometry(0.12, 0.3, 14);
    const spikes = [
      [0, 0.42, -0.1, -0.25, 0],
      [0, 0.98, -0.36, -0.55, 1],
      [0, 0.68, -0.47, -0.95, 1],
    ];
    for (const [x, y, z, rx, parent] of spikes) {
      const spike = new THREE.Mesh(spikeGeo, mats.accent);
      spike.position.set(x, y, z);
      spike.rotation.x = rx;
      (parent === 0 ? head : rig).add(spike);
    }
    // Chunky tail with a spike.
    tail = new THREE.Group();
    tail.position.set(0.34, 0.52, -0.28);
    tail.rotation.set(-0.35, 0.2, -0.95);
    const tailGeo = new THREE.ConeGeometry(0.19, 0.62, 16);
    const tailMesh = new THREE.Mesh(tailGeo, mats.body);
    tailMesh.position.y = 0.28;
    tail.add(tailMesh);
    const tailSpike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 10), mats.accent);
    tailSpike.position.set(0, 0.4, 0.1);
    tailSpike.rotation.x = 0.7;
    tail.add(tailSpike);
    rig.add(tail);
  }

  // --- Dizzy stars shown while stunned --------------------------------------
  const starGroup = new THREE.Group();
  starGroup.position.set(0, 2.0, 0);
  starGroup.visible = false;
  const starGeo = new THREE.ExtrudeGeometry(makeStarShape(0.13, 0.06), { depth: 0.05, bevelEnabled: false });
  starGeo.center();
  const starMat = std('#ffe14d', { emissive: '#ffb703', emissiveIntensity: 0.55, roughness: 0.3 });
  for (let i = 0; i < 3; i++) {
    const star = new THREE.Mesh(starGeo, starMat);
    const a = (i / 3) * Math.PI * 2;
    star.position.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
    star.rotation.y = -a + Math.PI / 2;
    star.name = 'dizzy-star';
    starGroup.add(star);
  }
  root.add(starGroup);

  const ch = {
    id,
    meta,
    group: root,
    rig,
    head,
    legL: legs[0],
    legR: legs[1],
    armL: id === 'blu' ? wings[0] : armL,
    armR: id === 'blu' ? wings[1] : armR,
    wings,
    tail,
    starGroup,
    phase: Math.random() * Math.PI * 2,
    yaw: 0,
    squash: 0,
    starPulse: 0,
    isOwl: id === 'blu',
    mats,
  };
  return ch;
}

export function disposeCharacter(ch) {
  if (!ch) return;
  ch.group.parent?.remove(ch.group);
  ch.group.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry?.dispose?.();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of materials) m?.dispose?.();
    }
  });
}

/**
 * Animate a character from its arena state. Position is handled by the scene.
 */
export function animateCharacter(ch, simPlayer, dt, time) {
  const speed = Math.hypot(simPlayer.vx, simPlayer.vz);
  const move = THREE.MathUtils.clamp(speed / 4.0, 0, 1);
  const stunned = simPlayer.stun > 0;
  const air = !simPlayer.grounded;

  // Yaw toward movement direction (partially, so the face stays readable).
  const targetYaw = speed > 0.25 ? THREE.MathUtils.clamp(Math.atan2(simPlayer.vx, simPlayer.vz) * 0.55, -0.65, 0.65) : 0;
  ch.yaw += (targetYaw - ch.yaw) * Math.min(1, dt * 9);
  ch.group.rotation.y = ch.yaw;

  ch.squash = Math.max(0, ch.squash - dt * 5.5);
  ch.starPulse = Math.max(0, ch.starPulse - dt * 4);

  // Walk cycle.
  if (!air && move > 0.05) ch.phase += dt * (7.5 + speed * 2.3);
  const swing = Math.sin(ch.phase) * move;
  const bounce = air ? 0 : Math.abs(Math.sin(ch.phase)) * 0.07 * move;
  const breathe = Math.sin(time * 2.3 + ch.phase * 0.01) * 0.018;

  // Legs.
  if (air) {
    ch.legL.rotation.x += (-0.55 - ch.legL.rotation.x) * Math.min(1, dt * 12);
    ch.legR.rotation.x += (0.35 - ch.legR.rotation.x) * Math.min(1, dt * 12);
  } else if (stunned) {
    ch.legL.rotation.x *= 0.85;
    ch.legR.rotation.x *= 0.85;
  } else {
    ch.legL.rotation.x = swing * 0.62;
    ch.legR.rotation.x = -swing * 0.62;
  }

  // Arms / wings.
  if (ch.isOwl) {
    // Wings flap while airborne, sway otherwise.
    const flap = air ? Math.sin(time * 26) * 0.6 : 0;
    const baseL = -0.3 + flap;
    const baseR = 0.3 - flap;
    ch.armL.rotation.z += (baseL - ch.armL.rotation.z) * Math.min(1, dt * 14);
    ch.armR.rotation.z += (baseR - ch.armR.rotation.z) * Math.min(1, dt * 14);
    ch.armL.rotation.x = Math.sin(ch.phase) * 0.35 * move;
    ch.armR.rotation.x = -Math.sin(ch.phase) * 0.35 * move;
  } else {
    const idleSway = Math.sin(time * 2.1 + 0.8) * 0.07;
    if (air) {
      ch.armL.rotation.z += (-2.25 - ch.armL.rotation.z) * Math.min(1, dt * 12);
      ch.armR.rotation.z += (2.25 - ch.armR.rotation.z) * Math.min(1, dt * 12);
      ch.armL.rotation.x = 0;
      ch.armR.rotation.x = 0;
    } else if (stunned) {
      // Dizzy arms hanging loosely.
      ch.armL.rotation.z += (-0.2 - ch.armL.rotation.z) * Math.min(1, dt * 8);
      ch.armR.rotation.z += (0.2 - ch.armR.rotation.z) * Math.min(1, dt * 8);
      ch.armL.rotation.x = Math.sin(time * 15) * 0.2;
      ch.armR.rotation.x = -Math.sin(time * 15) * 0.2;
    } else {
      ch.armL.rotation.z += ((-0.5 + idleSway) - ch.armL.rotation.z) * Math.min(1, dt * 10);
      ch.armR.rotation.z += ((0.5 - idleSway) - ch.armR.rotation.z) * Math.min(1, dt * 10);
      ch.armL.rotation.x = -swing * 0.58;
      ch.armR.rotation.x = swing * 0.58;
    }
  }

  // Tail wiggle.
  if (ch.tail) {
    const baseZ = ch.tail.userData.baseZ ?? (ch.tail.userData.baseZ = ch.tail.rotation.z);
    ch.tail.rotation.z = baseZ + Math.sin(time * 4.2 + 0.5) * 0.1 + swing * 0.12;
  }

  // Head: subtle idle tilt, or wobble when stunned.
  if (stunned) {
    ch.head.rotation.z = Math.sin(time * 18) * 0.16;
    ch.head.rotation.x = Math.sin(time * 13) * 0.07;
  } else {
    ch.head.rotation.z += (Math.sin(time * 1.8 + 0.4) * 0.035 + swing * 0.04 - ch.head.rotation.z) * Math.min(1, dt * 10);
    ch.head.rotation.x += ((air ? -0.08 : 0.02) - ch.head.rotation.x) * Math.min(1, dt * 8);
  }

  // Whole-body squash / stretch / wobble.
  const jumpStretch = air ? THREE.MathUtils.clamp(simPlayer.vy * 0.018, -0.07, 0.09) : 0;
  const sy = 1 + breathe + jumpStretch - ch.squash * 0.16;
  const sxz = 1 - breathe * 0.5 - jumpStretch * 0.35 + ch.squash * 0.1;
  ch.rig.scale.set(sxz, sy, sxz);
  ch.rig.position.y = bounce;
  const wobble = stunned ? Math.sin(time * 24) * 0.11 : 0;
  ch.rig.rotation.z += (wobble - ch.rig.rotation.z) * Math.min(1, dt * 14);
  ch.rig.rotation.x += ((air ? -0.06 : stunned ? 0.08 : move * 0.08) - ch.rig.rotation.x) * Math.min(1, dt * 8);

  // Dizzy stars.
  ch.starGroup.visible = stunned;
  if (stunned) {
    ch.starGroup.rotation.y = time * 6.5;
    ch.starGroup.position.y = 2.02 + Math.sin(time * 5) * 0.04;
    for (const star of ch.starGroup.children) {
      star.rotation.z = Math.sin(time * 9 + star.position.x) * 0.4;
    }
  }
}
