import * as THREE from 'three';

// 50-tile hidden pixel-art pictures. Landscape panels use a 10x5 picture,
// portrait panels use a tall 5x10 composition. Row 0 is the far side/top.
const PICTURE_DEFS = [
  {
    name: 'Estrella',
    palette: { a: '#2f6fd6', b: '#173a7a', y: '#ffd43b', o: '#ffb000', w: '#fff6b0' },
    wide: [
      'bbaoyyoabb',
      'bayywwyyab',
      'ooyywwyyoo',
      'bayywwyyab',
      'baaoyyoaab',
    ],
    tall: [
      'aayaa',
      'aayaa',
      'aywya',
      'oywyo',
      'yywyy',
      'yywyy',
      'oywyo',
      'aywya',
      'aayaa',
      'aayaa',
    ],
  },
  {
    name: 'Corazón',
    palette: { p: '#ffd9e8', r: '#ff4f7b', d: '#d81b60', l: '#ffb3c9' },
    wide: [
      'prrrpprrrp',
      'prlrrrrrrp',
      'pprrrrrrpp',
      'ppprrrrppp',
      'ppppddpppp',
    ],
    tall: [
      'rrprr',
      'rlrrr',
      'rrrrr',
      'rrrrr',
      'rrrrr',
      'rrrrr',
      'prrrp',
      'pprpp',
      'ppdpp',
      'ppppp',
    ],
  },
  {
    name: 'Cohete',
    palette: {
      a: '#252b6b',
      b: '#3b48a8',
      w: '#f8fbff',
      c: '#43d6ff',
      r: '#ff5964',
      o: '#ffb000',
      y: '#ffe066',
    },
    wide: [
      'aabaaaaaba',
      'aaarwwwwra',
      'oyrwwccwwr',
      'aaarwwwwra',
      'aabaaaaaba',
    ],
    tall: [
      'aaraa',
      'arrra',
      'awcwa',
      'awcwa',
      'rwwwr',
      'rwwwr',
      'rwwwr',
      'arrra',
      'ayoya',
      'aayaa',
    ],
  },
  {
    name: 'Corona',
    palette: {
      a: '#3a2a9e',
      g: '#ffd60a',
      y: '#ffe978',
      o: '#ff9f1c',
      r: '#ff4d6d',
      c: '#4dd8ff',
    },
    wide: [
      'agaaggaaga',
      'gryyccyyrg',
      'gggggggggg',
      'oggggggggo',
      'oyyyyyyyyo',
    ],
    tall: [
      'aaaaa',
      'gagag',
      'ggggg',
      'grcrg',
      'gyyyg',
      'gyyyg',
      'ggggg',
      'oyyyo',
      'aaaaa',
      'aaaaa',
    ],
  },
];

function decodePicture(def) {
  const decode = (rows, width, height) => {
    if (rows.length !== height) {
      throw new Error(`Picture "${def.name}" expected ${height} rows, got ${rows.length}`);
    }
    const pixels = [];
    for (let r = 0; r < height; r++) {
      const row = rows[r];
      if (row.length !== width) {
        throw new Error(`Picture "${def.name}" row ${r} expected ${width} columns, got ${row.length}`);
      }
      for (const ch of row) {
        const color = def.palette[ch];
        if (!color) throw new Error(`Picture "${def.name}" has unknown colour key "${ch}"`);
        pixels.push(color);
      }
    }
    return pixels;
  };
  return {
    name: def.name,
    wide: decode(def.wide, 10, 5),
    tall: decode(def.tall, 5, 10),
  };
}

export const PICTURES = PICTURE_DEFS.map(decodePicture);

export function getPicturePixels(pictureIndex, cols, rows) {
  const picture = PICTURES[pictureIndex % PICTURES.length];
  return cols >= rows ? picture.wide : picture.tall;
}

export const COVER_THEMES = [
  { base: '#12a8c7', dark: '#0a7c98', light: '#8ceaf5', question: '#fff2a8', stroke: '#0c2a5e' },
  { base: '#8458f5', dark: '#5e36cf', light: '#d4c3ff', question: '#fff2a8', stroke: '#24145f' },
  { base: '#ff7657', dark: '#df4f31', light: '#ffc7b8', question: '#fff8cf', stroke: '#521a2e' },
  { base: '#2fb56b', dark: '#1c8b50', light: '#a7f0c4', question: '#fff5a8', stroke: '#0d3b2e' },
];

function setupTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function makeCoverTexture(arenaIndex) {
  const theme = COVER_THEMES[arenaIndex % COVER_THEMES.length];
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = theme.dark;
  ctx.fillRect(0, 0, size, size);
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, theme.light);
  bg.addColorStop(0.18, theme.base);
  bg.addColorStop(1, theme.dark);
  ctx.fillStyle = bg;
  roundRect(ctx, 2, 2, size - 4, size - 4, 26);
  ctx.fill();

  // Diagonal candy stripes, subtle so the "?" stays readable.
  ctx.save();
  roundRect(ctx, 2, 2, size - 4, size - 4, 26);
  ctx.clip();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#ffffff';
  for (let i = -size; i < size * 2; i += 36) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 14, 0);
    ctx.lineTo(i - size + 14, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Sticker-like inner border.
  ctx.lineWidth = 7;
  ctx.strokeStyle = theme.light;
  roundRect(ctx, 10, 10, size - 20, size - 20, 20);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(8, 20, 60, 0.35)';
  roundRect(ctx, 4, 4, size - 8, size - 8, 24);
  ctx.stroke();

  // Little corner studs.
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (const [x, y] of [[25, 25], [size - 25, 25], [25, size - 25], [size - 25, size - 25]]) {
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Chunky question mark.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 88px "Arial Black", "Lilita One", Impact, sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 13;
  ctx.strokeStyle = theme.stroke;
  ctx.strokeText('?', size / 2, size / 2 + 6);
  ctx.fillStyle = theme.question;
  ctx.fillText('?', size / 2, size / 2 + 6);

  // Soft top-left shine.
  const shine = ctx.createLinearGradient(0, 0, size, size * 0.8);
  shine.addColorStop(0, 'rgba(255,255,255,0.28)');
  shine.addColorStop(0.45, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  roundRect(ctx, 6, 6, size - 12, size - 12, 22);
  ctx.fill();

  return setupTexture(canvas);
}

/**
 * A single neutral, shaded ceramic tile shared by all 50 hidden tiles. The
 * actual picture colour is applied per instance (InstancedMesh.setColorAt),
 * so there is one tiny texture instead of fifty separate canvases.
 */
export function makeTileTexture() {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Printed-tile shading; multiplies with each tile's picture colour.
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, 'rgba(255,255,255,0.35)');
  grad.addColorStop(0.42, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(16,14,66,0.2)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(0, 0, size, 5);
  ctx.fillRect(0, 0, 5, size);
  ctx.fillStyle = 'rgba(8,8,50,0.2)';
  ctx.fillRect(0, size - 5, size, 5);
  ctx.fillRect(size - 5, 0, 5, size);

  // Hand-made toy motif, subtle enough to keep the pixel art readable.
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(size - 23, 23, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  ctx.moveTo(22, size - 13);
  ctx.lineTo(31, size - 22);
  ctx.lineTo(40, size - 13);
  ctx.lineTo(31, size - 4);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  return setupTexture(canvas);
}

export function drawStar(ctx, cx, cy, outer, inner, points = 5, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rotation + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function makeDiscTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;

  // Token body.
  const grad = ctx.createRadialGradient(c - 36, c - 46, 20, c, c, 130);
  grad.addColorStop(0, '#ff7ea8');
  grad.addColorStop(0.55, '#fa3d7c');
  grad.addColorStop(1, '#c9145c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, 128, 0, Math.PI * 2);
  ctx.fill();

  // Outer ring.
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#ffcf33';
  ctx.beginPath();
  ctx.arc(c, c, 113, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#8f1c4d';
  ctx.beginPath();
  ctx.arc(c, c, 123, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, 103, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(143,28,77,0.55)';
  ctx.stroke();

  // Inner pale disc.
  ctx.fillStyle = '#fff7df';
  ctx.beginPath();
  ctx.arc(c, c, 92, 0, Math.PI * 2);
  ctx.fill();

  // Star mascot.
  drawStar(ctx, c, c - 2, 82, 43);
  ctx.fillStyle = '#ffd43b';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#3c1b55';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Star face.
  ctx.fillStyle = '#2a1650';
  ctx.beginPath();
  ctx.arc(c - 23, c - 8, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c + 23, c - 8, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(c - 26, c - 11, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c + 20, c - 11, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a1650';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(c, c + 4, 19, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 95, 130, 0.55)';
  ctx.beginPath();
  ctx.arc(c - 42, c + 8, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c + 42, c + 8, 9, 0, Math.PI * 2);
  ctx.fill();

  // Shine arc.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(c, c, 119, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();

  return setupTexture(canvas);
}

export function makeStarShape(outer = 0.5, inner = 0.22, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}
