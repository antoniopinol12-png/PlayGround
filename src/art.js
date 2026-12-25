import * as THREE from 'three';

// 5x5 hidden pixel-art pictures. Row 0 is the far side of the frame.
export const PICTURES = [
  {
    name: 'Estrella',
    pixels: [
      '#8fd4ff', '#3d9df6', '#ffc300', '#3d9df6', '#8fd4ff',
      '#3d9df6', '#ffc300', '#ffe14d', '#ffc300', '#3d9df6',
      '#ffc300', '#ffe14d', '#fff6b0', '#ffe14d', '#ffc300',
      '#3d9df6', '#ffc300', '#ffe14d', '#ffc300', '#3d9df6',
      '#3d9df6', '#ffb000', '#3d9df6', '#ffb000', '#3d9df6',
    ],
  },
  {
    name: 'Corazón',
    pixels: [
      '#ffd9e8', '#ff4f7b', '#ffd9e8', '#ff4f7b', '#ffd9e8',
      '#ff4f7b', '#ffb3c9', '#ff4f7b', '#ff4f7b', '#ff4f7b',
      '#ffd9e8', '#ff4f7b', '#ff4f7b', '#ff4f7b', '#ffd9e8',
      '#ffd9e8', '#ffd9e8', '#f02a60', '#ffd9e8', '#ffd9e8',
      '#ffd9e8', '#ffd9e8', '#d81b60', '#ffd9e8', '#ffd9e8',
    ],
  },
  {
    name: 'Cohete',
    pixels: [
      '#252b6b', '#ffe066', '#f8fbff', '#252b6b', '#ffe066',
      '#252b6b', '#f8fbff', '#43d6ff', '#f8fbff', '#252b6b',
      '#ff5964', '#f8fbff', '#f8fbff', '#f8fbff', '#ff5964',
      '#252b6b', '#ff5964', '#f8fbff', '#ff5964', '#252b6b',
      '#252b6b', '#ff9f1c', '#ffe066', '#ff9f1c', '#252b6b',
    ],
  },
  {
    name: 'Corona',
    pixels: [
      '#ffd60a', '#3a2a9e', '#ffd60a', '#3a2a9e', '#ffd60a',
      '#ffe978', '#ffd60a', '#ffe978', '#ffd60a', '#ffe978',
      '#ffd60a', '#ff4d6d', '#ffd60a', '#4dd8ff', '#ffd60a',
      '#ff9f1c', '#ffd60a', '#ffd60a', '#ffd60a', '#ff9f1c',
      '#3a2a9e', '#ffb703', '#ffd60a', '#ffb703', '#3a2a9e',
    ],
  },
];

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

export function makeTileTextures(pictureIndex) {
  const picture = PICTURES[pictureIndex % PICTURES.length];
  const textures = [];
  const size = 128;
  for (let i = 0; i < 25; i++) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const color = picture.pixels[i];
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size, size);

    // Slight printed-tile shading; enough to read as a ceramic tile but keeps
    // the pixel art colours crisp.
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, 'rgba(255,255,255,0.2)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.02)');
    grad.addColorStop(1, 'rgba(12,10,60,0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 0, size, 5);
    ctx.fillRect(0, 0, 5, size);
    ctx.fillStyle = 'rgba(8,8,50,0.16)';
    ctx.fillRect(0, size - 5, size, 5);
    ctx.fillRect(size - 5, 0, 5, size);

    // Decorative motif per picture family adds a hand-made toy feel.
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#ffffff';
    if (pictureIndex % 2 === 0) {
      ctx.beginPath();
      ctx.arc(size - 24, 24, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(size - 30, 14);
      ctx.lineTo(size - 14, 30);
      ctx.lineTo(size - 30, 46);
      ctx.lineTo(size - 46, 30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    textures.push(setupTexture(canvas));
  }
  return textures;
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
