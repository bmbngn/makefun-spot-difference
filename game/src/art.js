// ONE SEASON LATER — procedural canvas art. Every scene is drawn twice
// from the same object list: left in its season, right one season later.
// Backgrounds (sky, hills, ground, water) take the season palette, which
// shifts for free; objects keep their authored colours unless their
// difference changes them, so the eye hunts objects, not wallpaper.
// All drawing is in panel-local units (x 0..100, y 0..100) scaled by the
// caller, which keeps click coordinates and art coordinates identical.

import { PALETTES } from './data.js';

const TAU = Math.PI * 2;

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function ellipse(ctx, x, y, rx, ry, fill, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function line(ctx, x1, y1, x2, y2, stroke, w) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke();
}

// Deterministic scatter (grass tufts, snow dots, stars of sand) so both
// panels share the same texture and screenshots never flicker.
function scatter(ctx, seed, n, y0, y1, color, r) {
  let a = seed >>> 0;
  const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const x = rnd() * 100, y = y0 + rnd() * (y1 - y0);
    ctx.beginPath(); ctx.arc(x, y, r * (0.6 + rnd() * 0.8), 0, TAU); ctx.fill();
  }
}

const WATER_BIOMES = { harbor: 62, pond: 64, beach: 30, mountain: 70, oasis: 78 };

// One panel background: sky gradient, far hills or skyline, ground or
// water, a path where the biome wants one, season texture on top.
export function drawBackground(ctx, scene, season) {
  const [skyTop, skyBot, far, near, ground] = PALETTES[season];
  const sky = ctx.createLinearGradient(0, 0, 0, 100);
  sky.addColorStop(0, skyTop); sky.addColorStop(0.62, skyBot); sky.addColorStop(1, ground);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 100, 100);

  // Far ridge: mountains for the lake, rooftops for streets, hills else.
  ctx.fillStyle = far;
  ctx.beginPath(); ctx.moveTo(0, 58);
  if (scene.biome === 'mountain') {
    [[0, 58], [14, 30], [26, 50], [40, 24], [54, 48], [68, 28], [82, 50], [100, 34], [100, 58]]
      .forEach(([x, y]) => ctx.lineTo(x, y));
  } else if (scene.biome === 'street' || scene.biome === 'snowvillage' || scene.biome === 'market') {
    [[0, 58], [0, 40], [12, 40], [18, 33], [26, 40], [40, 40], [47, 32], [55, 40], [70, 40], [77, 34], [85, 40], [100, 40], [100, 58]]
      .forEach(([x, y]) => ctx.lineTo(x, y));
  } else {
    for (let x = 0; x <= 100; x += 5) ctx.lineTo(x, 52 - Math.sin(x * 0.11 + 1) * 7 - Math.sin(x * 0.031) * 4);
    ctx.lineTo(100, 58);
  }
  ctx.closePath(); ctx.fill();

  // Near ground band.
  ctx.fillStyle = near;
  ctx.beginPath(); ctx.moveTo(0, 66);
  for (let x = 0; x <= 100; x += 5) ctx.lineTo(x, 64 - Math.sin(x * 0.09 + 3) * 3);
  ctx.lineTo(100, 100); ctx.lineTo(0, 100); ctx.closePath(); ctx.fill();
  ctx.fillStyle = ground;
  ctx.beginPath(); ctx.moveTo(0, 78);
  for (let x = 0; x <= 100; x += 5) ctx.lineTo(x, 77 - Math.sin(x * 0.07) * 2.4);
  ctx.lineTo(100, 100); ctx.lineTo(0, 100); ctx.closePath(); ctx.fill();

  // Water where the biome has it; winter freezes it pale.
  const waterY = WATER_BIOMES[scene.biome];
  if (waterY) {
    const frozen = season === 3;
    const grad = ctx.createLinearGradient(0, waterY, 0, 100);
    grad.addColorStop(0, frozen ? '#dff3ff' : '#5fd4f3');
    grad.addColorStop(1, frozen ? '#bfe6ff' : '#118ab2');
    ctx.fillStyle = grad;
    if (scene.biome === 'beach') ctx.fillRect(0, waterY, 100, 26);
    else if (scene.biome === 'oasis') ellipse(ctx, 50, 86, 30, 11, grad);
    else { roundRect(ctx, 2, waterY, 96, 100 - waterY, 4); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 0.55;
    for (let i = 0; i < 7; i++) {
      const y = waterY + 4 + i * ((96 - waterY) / 7);
      ctx.beginPath();
      for (let x = 4; x < 96; x += 4) ctx.lineTo(x, y + Math.sin(x * 0.5 + i * 2) * 0.7);
      ctx.stroke();
    }
    if (scene.biome === 'beach') { ctx.fillStyle = '#ffe3a3'; ctx.fillRect(0, 54, 100, 46); }
  }

  // Winding path for land biomes.
  if (!waterY || scene.biome === 'pond') {
    ctx.strokeStyle = season === 3 ? '#ffffff' : '#f2d5a0';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(44, 100);
    ctx.bezierCurveTo(40, 86, 58, 80, 52, 68);
    ctx.stroke();
  }

  // Season texture: blossom/snow dots in the air, leaves or grass below.
  if (season === 3) scatter(ctx, 41, 46, 4, 92, 'rgba(255,255,255,0.9)', 0.55);
  if (season === 0) scatter(ctx, 97, 26, 8, 70, 'rgba(255,183,213,0.85)', 0.6);
  if (season === 2) scatter(ctx, 53, 30, 62, 98, 'rgba(217,79,48,0.55)', 0.7);
  if (season === 1) scatter(ctx, 71, 34, 66, 98, 'rgba(46,139,110,0.5)', 0.55);
}

// One object, centred on (x, y) with radius s. `v` is the variant:
// 0 = as authored, 1 = the changed state a difference flips to (snowy
// canopy, folded umbrella, lit lamp, hat on the cat...), 2 = fruiting /
// blossoming. Colours come from the data; shapes are all hand-drawn here.
export function drawObject(ctx, kind, x, y, s, c, v = 0) {
  ctx.save();
  ctx.translate(x, y);
  const u = s / 5; // most shapes are authored around radius 5
  ctx.scale(u, u);
  ctx.lineJoin = 'round';
  switch (kind) {
    case 'sun': {
      ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 1.1;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        line(ctx, Math.cos(a) * 4.6, Math.sin(a) * 4.6, Math.cos(a) * 6.2, Math.sin(a) * 6.2, '#ffb703', 1.1);
      }
      circle(ctx, 0, 0, 4.2, c); circle(ctx, -1.3, -0.6, 0.5, '#8a5a00'); circle(ctx, 1.3, -0.6, 0.5, '#8a5a00');
      ctx.beginPath(); ctx.arc(0, 0.6, 1.7, 0.25, Math.PI - 0.25); ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 0.6; ctx.stroke();
      break;
    }
    case 'cloud': {
      ellipse(ctx, 0, 1, 6.4, 2.7, c); circle(ctx, -3.4, -0.6, 3, c); circle(ctx, 0.6, -1.8, 3.8, c); circle(ctx, 4, -0.4, 2.8, c);
      break;
    }
    case 'tree': {
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(-0.8, 1.5, 1.6, 5);
      circle(ctx, 0, -2.6, 4.8, c); circle(ctx, -3.6, 0.4, 3.4, c); circle(ctx, 3.6, 0.4, 3.4, c); circle(ctx, 0, 1.2, 3.8, c);
      if (v === 1) { // snowy canopy needs a pale-blue edge on a white ground
        ctx.strokeStyle = '#a8d8f0'; ctx.lineWidth = 0.55;
        ctx.beginPath(); ctx.arc(0, -2.6, 4.8, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(-3.6, 0.4, 3.4, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(3.6, 0.4, 3.4, 0, TAU); ctx.stroke();
      }
      if (v === 1) { // snow load
        ellipse(ctx, 0, -6.4, 3.6, 1.3, '#ffffff'); ellipse(ctx, -3.6, -2.4, 2.4, 1, '#ffffff'); ellipse(ctx, 3.6, -2.4, 2.4, 1, '#ffffff');
      }
      if (v === 2) { // fruit / blossom dots
        [[-2.6, -3.6], [1.8, -5], [3.4, -0.6], [-3.8, 0.8], [0.4, -1.4], [2.2, 2]].forEach(([dx, dy]) => circle(ctx, dx, dy, 0.85, '#ff4d6d'));
      }
      break;
    }
    case 'pine': {
      ctx.fillStyle = '#7a4a28'; ctx.fillRect(-0.7, 3.4, 1.4, 3.4);
      poly(ctx, [[0, -7.4], [3.4, -2.4], [-3.4, -2.4]], c);
      poly(ctx, [[0, -4.6], [4.4, 1], [-4.4, 1]], c);
      poly(ctx, [[0, -1.4], [5.2, 4.4], [-5.2, 4.4]], c);
      if (v === 1) { ellipse(ctx, 0, -6.8, 1.7, 0.8, '#fff'); ellipse(ctx, -2.6, 0.4, 2, 0.8, '#fff'); ellipse(ctx, 2.8, 3.6, 2.2, 0.9, '#fff'); }
      break;
    }
    case 'palm': {
      ctx.strokeStyle = '#a9714b'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, 6.4); ctx.quadraticCurveTo(1.4, 0, 0.4, -4.6); ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 1.25;
      for (const a of [-2.7, -2.0, -1.25, -0.5, 0.15]) {
        ctx.beginPath(); ctx.moveTo(0.4, -4.6);
        ctx.quadraticCurveTo(0.4 + Math.cos(a) * 4.4, -4.6 + Math.sin(a) * 4.4 - 1.6,
          0.4 + Math.cos(a) * 6.6, -4.6 + Math.sin(a) * 6.6 + (v === 1 ? 2.6 : 0.6));
        ctx.stroke();
      }
      circle(ctx, -0.8, -3.8, 1, '#8a5a33'); circle(ctx, 1.6, -3.6, 1, '#8a5a33');
      break;
    }
    case 'cactus': {
      ctx.fillStyle = c;
      roundRect(ctx, -1.7, -6.4, 3.4, 12.4, 1.7); ctx.fill();
      roundRect(ctx, -5, -3.4, 2.2, 5.4, 1.1); ctx.fill(); roundRect(ctx, -5, 0.6, 3.6, 2, 1); ctx.fill();
      roundRect(ctx, 2.8, -4.8, 2.2, 6.4, 1.1); ctx.fill(); roundRect(ctx, 1.2, -0.4, 3.8, 2, 1); ctx.fill();
      if (v === 1) { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; circle(ctx, Math.cos(a) * 1.7, -7 + Math.sin(a) * 1.7, 1.15, '#ff6bcb'); } circle(ctx, 0, -7, 1.2, '#ffd93d'); }
      break;
    }
    case 'house': {
      ctx.fillStyle = c; ctx.fillRect(-5, -1.6, 10, 7.6);
      poly(ctx, [[-6.2, -1.6], [0, -7], [6.2, -1.6]], '#e63946');
      if (v === 1) poly(ctx, [[-6.2, -1.6], [0, -7], [6.2, -1.6], [4.6, -2.6], [0, -6], [-4.6, -2.6]], '#ffffff');
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(-1.3, 1.6, 2.6, 4.4);
      circle(ctx, 0.7, 3.8, 0.34, '#ffd93d');
      ctx.fillStyle = v === 2 ? '#fff3b0' : '#bdefff';
      ctx.fillRect(-4.2, 0.2, 2.4, 2.4); ctx.fillRect(1.9, 0.2, 2.4, 2.4);
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 0.45;
      ctx.strokeRect(-4.2, 0.2, 2.4, 2.4); ctx.strokeRect(1.9, 0.2, 2.4, 2.4);
      if (v === 2) { circle(ctx, -3, 3.4, 0.8, '#ff6bcb'); circle(ctx, 3.1, 3.4, 0.8, '#ef476f'); circle(ctx, 0, -4.6, 0.9, '#ffd93d'); }
      ctx.fillStyle = '#b8c4ce'; ctx.fillRect(3.2, -6.4, 1.5, 3);
      break;
    }
    case 'lighthouse': {
      poly(ctx, [[-2.6, 6.4], [-1.7, -4.4], [1.7, -4.4], [2.6, 6.4]], '#ffffff');
      ctx.fillStyle = c; ctx.fillRect(-2.25, -1.8, 4.5, 2.2); ctx.fillRect(-2.55, 2.8, 5.1, 2.2);
      ctx.fillStyle = '#33415c'; ctx.fillRect(-2.1, -6.2, 4.2, 1.9);
      circle(ctx, 0, -5.2, 1.15, v === 1 ? '#ffe66d' : '#bdefff');
      poly(ctx, [[-2.6, -6.2], [0, -8.4], [2.6, -6.2]], '#e63946');
      if (v === 1) poly(ctx, [[1.4, -5.6], [11, -8.6], [11, -2.4]], 'rgba(255,230,109,0.5)');
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(-0.9, 3.6, 1.8, 2.8);
      break;
    }
    case 'stall': {
      ctx.fillStyle = '#a9714b'; ctx.fillRect(-5.4, 1.2, 10.8, 4.6);
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(-5.4, 1.2, 10.8, 1.1);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : c;
        poly(ctx, [[-6 + i * 2.4, -3.4], [-3.6 + i * 2.4, -3.4], [-4.2 + i * 2.4, -6.2], [-5.4 + i * 2.4, -6.2]], ctx.fillStyle);
        circle(ctx, -4.8 + i * 2.4, -3.3, 1.2, ctx.fillStyle);
      }
      line(ctx, -5.2, -3.4, -5.2, 1.2, '#8a5a33', 0.7); line(ctx, 5.2, -3.4, 5.2, 1.2, '#8a5a33', 0.7);
      const goods = v === 1 ? ['#f07d1a', '#f59a23', '#e8762d', '#f07d1a'] : ['#ef476f', '#ffd93d', '#06d6a0', '#ff8fab'];
      goods.forEach((g, i) => circle(ctx, -3.6 + i * 2.4, 0.2, 1.15, g));
      break;
    }
    case 'tent': {
      poly(ctx, [[0, -6.4], [6.6, 5.4], [-6.6, 5.4]], c);
      poly(ctx, [[0, -6.4], [6.6, 5.4], [0, 5.4]], 'rgba(0,0,0,0.13)');
      poly(ctx, [[0, -1.6], [2.5, 5.4], [-2.5, 5.4]], '#5b3a29');
      if (v === 1) poly(ctx, [[0, -6.4], [2.8, -1.4], [-2.8, -1.4]], '#ffffff');
      line(ctx, 0, -6.4, 0, -8.2, '#8a5a33', 0.55);
      poly(ctx, [[0, -8.2], [2.6, -7.3], [0, -6.4]], '#ef476f');
      break;
    }
    case 'boat': {
      poly(ctx, [[-6.4, 2.2], [6.4, 2.2], [4.4, 5.6], [-4.4, 5.6]], '#a9714b');
      ctx.fillStyle = c; ctx.fillRect(-6.4, 1.2, 12.8, 1.3);
      line(ctx, 0, 1.4, 0, -6.8, '#8a5a33', 0.7);
      if (v === 1) { poly(ctx, [[0.4, -6.4], [0.4, 0.8], [4.6, 0.8]], '#e8eef2'); }
      else {
        poly(ctx, [[0.4, -6.8], [0.4, 0.8], [5.2, 0.8]], '#ffffff');
        poly(ctx, [[-0.4, -5.6], [-0.4, 0.8], [-4.2, 0.8]], c);
      }
      poly(ctx, [[0, -6.8], [2.6, -6], [0, -5.2]], '#ef476f');
      break;
    }
    case 'pumpkin': {
      ellipse(ctx, 0, 0.8, 4.9, 4, c); ellipse(ctx, 0, 0.8, 3, 4.1, c); ellipse(ctx, 0, 0.8, 1.4, 4.15, c);
      ctx.strokeStyle = 'rgba(146,64,14,0.55)'; ctx.lineWidth = 0.5;
      ellipse(ctx, 0, 0.8, 3, 4.1); ctx.stroke(); ellipse(ctx, 0, 0.8, 4.9, 4); ctx.stroke();
      ctx.fillStyle = '#2e8b6e'; ctx.fillRect(-0.7, -4.6, 1.4, 2);
      poly(ctx, [[-2.6, -0.6], [-1.2, -0.6], [-1.9, 0.8]], '#5b3a29');
      poly(ctx, [[1.2, -0.6], [2.6, -0.6], [1.9, 0.8]], '#5b3a29');
      ctx.beginPath(); ctx.arc(0, 1.4, 2.3, 0.3, Math.PI - 0.3); ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 0.8; ctx.stroke();
      break;
    }
    case 'snowman': {
      circle(ctx, 0, 3.4, 3.9, c); circle(ctx, 0, -1.8, 2.9, c);
      ctx.strokeStyle = '#cfe6f5'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.arc(0, 3.4, 3.9, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -1.8, 2.9, 0, TAU); ctx.stroke();
      circle(ctx, -1, -2.6, 0.42, '#33415c'); circle(ctx, 1, -2.6, 0.42, '#33415c');
      poly(ctx, [[0, -1.9], [3.2, -1.4], [0, -1]], '#f07d1a');
      ctx.fillStyle = '#e63946'; ctx.fillRect(-2.6, 0.2, 5.2, 1.3); ctx.fillRect(1.2, 1.2, 1.3, 3);
      circle(ctx, 0, 3, 0.45, '#33415c'); circle(ctx, 0, 4.6, 0.45, '#33415c');
      if (v !== 1) { ctx.fillStyle = '#33415c'; ctx.fillRect(-2.2, -6.6, 4.4, 2.2); ctx.fillRect(-3.2, -4.6, 6.4, 0.8); }
      line(ctx, -2.6, 1.8, -6, -0.6, '#8a5a33', 0.65); line(ctx, 2.6, 1.8, 6, -1.2, '#8a5a33', 0.65);
      break;
    }
    case 'kite': {
      poly(ctx, [[0, -5.4], [3.8, 0], [0, 5.4], [-3.8, 0]], c);
      poly(ctx, [[0, -5.4], [3.8, 0], [0, 0]], 'rgba(255,255,255,0.45)');
      poly(ctx, [[0, 5.4], [-3.8, 0], [0, 0]], 'rgba(0,0,0,0.14)');
      ctx.strokeStyle = '#8d99ae'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(0, 5.4); ctx.quadraticCurveTo(2.4, 8.4, -0.6, 11); ctx.stroke();
      [[1.6, 7.6], [0.4, 9.6]].forEach(([dx, dy]) => { poly(ctx, [[dx - 1.1, dy - 0.7], [dx + 1.1, dy - 0.7], [dx, dy + 0.9]], '#ffd93d'); });
      break;
    }
    case 'balloon': {
      ellipse(ctx, 0, -2.4, 4.4, 5.2, c);
      ellipse(ctx, 0, -2.4, 1.9, 5.2, 'rgba(255,255,255,0.4)');
      line(ctx, -2.4, 2.2, -1.7, 5, '#8a5a33', 0.5); line(ctx, 2.4, 2.2, 1.7, 5, '#8a5a33', 0.5);
      ctx.fillStyle = '#b07a45'; ctx.fillRect(-1.9, 5, 3.8, 2.6);
      break;
    }
    case 'bird': case 'seagull': {
      ellipse(ctx, 0, 0.6, 3.9, 2.7, c);
      circle(ctx, 3.2, -1.6, 2, c);
      poly(ctx, [[4.9, -1.8], [7, -1.1], [4.9, -0.5]], '#ffb703');
      circle(ctx, 3.7, -2.1, 0.42, '#22304a');
      ellipse(ctx, -0.6, 0.2, 2.5, 1.6, 'rgba(0,0,0,0.16)', -0.4);
      poly(ctx, [[-3.6, 0], [-6.6, -1.8], [-6.2, 1.6]], c);
      if (v === 1) { circle(ctx, -1.4, 3.6, 1.5, '#fff7e6'); circle(ctx, 1.2, 3.8, 1.5, '#fff7e6'); }
      else line(ctx, -0.6, 3.1, -0.6, 4.8, '#ffb703', 0.55), line(ctx, 1.2, 3.1, 1.2, 4.8, '#ffb703', 0.55);
      break;
    }
    case 'owl': {
      ellipse(ctx, 0, 0.6, 3.6, 4.6, c);
      circle(ctx, -1.5, -2.2, 1.55, '#fff7e6'); circle(ctx, 1.5, -2.2, 1.55, '#fff7e6');
      circle(ctx, -1.5, -2.2, 0.72, '#22304a'); circle(ctx, 1.5, -2.2, 0.72, '#22304a');
      poly(ctx, [[-0.7, -0.9], [0.7, -0.9], [0, 0.3]], '#ffb703');
      poly(ctx, [[-3.2, -4.6], [-1.4, -3.4], [-3.4, -2.6]], c);
      poly(ctx, [[3.2, -4.6], [1.4, -3.4], [3.4, -2.6]], c);
      ellipse(ctx, 0, 2.6, 2.2, 2.6, 'rgba(255,247,230,0.75)');
      break;
    }
    case 'cat': {
      ellipse(ctx, 0, 2.4, 3.9, 2.9, c);
      circle(ctx, 3.1, -0.8, 2.5, c);
      poly(ctx, [[1.2, -2.6], [1.7, -5], [3.1, -3.2]], c);
      poly(ctx, [[3.6, -3.3], [5, -5.1], [5.4, -2.7]], c);
      circle(ctx, 2.5, -1.1, 0.4, '#22304a'); circle(ctx, 4.3, -1.1, 0.4, '#22304a');
      poly(ctx, [[3.1, -0.2], [3.8, -0.2], [3.45, 0.35]], '#ff8fab');
      ctx.strokeStyle = c; ctx.lineWidth = 1.15;
      ctx.beginPath(); ctx.moveTo(-3.8, 2); ctx.quadraticCurveTo(-6.6, 0.6, -5.8, -2.8); ctx.stroke();
      if (v === 1) { // scarf + hat: dressed for next season
        ctx.fillStyle = '#e63946'; ctx.fillRect(1.2, 0.9, 4, 1.25); ctx.fillRect(4.2, 1.9, 1.2, 2.6);
        poly(ctx, [[1.4, -3.4], [3.2, -6.2], [5, -3.4]], '#118ab2'); circle(ctx, 3.2, -6.3, 0.85, '#ffffff');
      }
      break;
    }
    case 'dog': {
      ellipse(ctx, -0.4, 1.8, 4.3, 2.7, c);
      circle(ctx, 3.8, -0.8, 2.4, c);
      ellipse(ctx, 2.6, -1.8, 1, 2.1, 'rgba(0,0,0,0.2)', 0.35);
      circle(ctx, 4.4, -1.2, 0.4, '#22304a');
      ellipse(ctx, 5.7, 0.2, 1.15, 0.85, c); circle(ctx, 6.6, -0.1, 0.5, '#22304a');
      ctx.strokeStyle = c; ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.moveTo(-4.5, 0.8); ctx.quadraticCurveTo(-6.8, -0.8, -6.2, -3); ctx.stroke();
      line(ctx, -2.8, 4, -2.8, 6, c, 1.2); line(ctx, 2.2, 4, 2.2, 6, c, 1.2);
      ctx.fillStyle = '#e63946'; ctx.fillRect(2.2, 0.9, 2.6, 1);
      break;
    }
    case 'duck': {
      ellipse(ctx, 0, 1.6, 4.4, 3, c);
      circle(ctx, 3.6, -1.8, 2.3, c);
      ellipse(ctx, 6, -1.3, 1.7, 0.95, '#ff8c42');
      circle(ctx, 4.2, -2.3, 0.42, '#22304a');
      ellipse(ctx, -0.8, 1.2, 2.7, 1.7, 'rgba(0,0,0,0.14)', -0.35);
      if (v === 1) { circle(ctx, -4.6, 3.4, 1.6, '#ffe66d'); circle(ctx, -6.8, 4.2, 1.3, '#ffe66d'); }
      break;
    }
    case 'frog': {
      ellipse(ctx, 0, 1.8, 4.5, 3.3, c);
      circle(ctx, -2.5, -1.7, 1.55, c); circle(ctx, 2.5, -1.7, 1.55, c);
      circle(ctx, -2.5, -1.9, 0.95, '#ffffff'); circle(ctx, 2.5, -1.9, 0.95, '#ffffff');
      circle(ctx, -2.5, -1.9, 0.45, '#22304a'); circle(ctx, 2.5, -1.9, 0.45, '#22304a');
      ctx.beginPath(); ctx.arc(0, 0.9, 2.6, 0.35, Math.PI - 0.35); ctx.strokeStyle = '#0b6e4f'; ctx.lineWidth = 0.7; ctx.stroke();
      ellipse(ctx, -4.4, 4.4, 1.9, 1.1, c); ellipse(ctx, 4.4, 4.4, 1.9, 1.1, c);
      circle(ctx, -3.4, 2.2, 0.9, 'rgba(255,143,171,0.8)'); circle(ctx, 3.4, 2.2, 0.9, 'rgba(255,143,171,0.8)');
      break;
    }
    case 'fish': {
      ellipse(ctx, 0, 0, 4.4, 2.7, c);
      poly(ctx, [[-4, 0], [-7, -2.8], [-7, 2.8]], c);
      circle(ctx, 2.6, -0.7, 0.55, '#22304a');
      ctx.beginPath(); ctx.arc(1.2, 0, 2.1, -1.1, 1.1); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.6; ctx.stroke();
      poly(ctx, [[-0.6, -2.4], [1.4, -4.2], [2.2, -2.2]], c);
      break;
    }
    case 'crab': {
      ellipse(ctx, 0, 1.2, 4.2, 2.9, c);
      circle(ctx, -5.4, -1.6, 2, c); circle(ctx, 5.4, -1.6, 2, c);
      poly(ctx, [[-5.4, -3.4], [-3.8, -1.8], [-6.8, -1.2]], '#fff1e6');
      poly(ctx, [[5.4, -3.4], [3.8, -1.8], [6.8, -1.2]], '#fff1e6');
      line(ctx, -1.4, -1.2, -1.8, -3.2, c, 0.7); line(ctx, 1.4, -1.2, 1.8, -3.2, c, 0.7);
      circle(ctx, -1.9, -3.6, 0.85, '#ffffff'); circle(ctx, 1.9, -3.6, 0.85, '#ffffff');
      circle(ctx, -1.9, -3.6, 0.4, '#22304a'); circle(ctx, 1.9, -3.6, 0.4, '#22304a');
      for (const sgn of [-1, 1]) for (let i = 0; i < 3; i++)
        line(ctx, sgn * 3.8, 2.4 + i * 0.9, sgn * 6.4, 3.6 + i * 1.1, c, 0.75);
      break;
    }
    case 'camel': {
      ellipse(ctx, -0.6, 0.4, 5.2, 3.1, c);
      circle(ctx, -2.4, -2.6, 2.3, c); circle(ctx, 1.2, -2.9, 2.5, c);
      ctx.strokeStyle = c; ctx.lineWidth = 2.1;
      ctx.beginPath(); ctx.moveTo(4.2, -0.6); ctx.quadraticCurveTo(6.4, -3.4, 6.2, -6); ctx.stroke();
      ellipse(ctx, 7, -6.2, 2, 1.35, c);
      circle(ctx, 6.8, -6.7, 0.4, '#22304a');
      line(ctx, -3.8, 3, -3.8, 7, c, 1.5); line(ctx, 2.6, 3, 2.6, 7, c, 1.5);
      if (v === 1) { ctx.fillStyle = '#ef476f'; ctx.fillRect(-3.6, -3.4, 5.6, 2.6); circle(ctx, -0.8, -2.1, 0.9, '#ffd93d'); }
      break;
    }
    case 'butterfly': {
      ellipse(ctx, -3, -1.8, 3.1, 2.2, c, -0.55); ellipse(ctx, 3, -1.8, 3.1, 2.2, c, 0.55);
      ellipse(ctx, -2.6, 2, 2.5, 1.8, c, 0.5); ellipse(ctx, 2.6, 2, 2.5, 1.8, c, -0.5);
      circle(ctx, -3.2, -2, 0.8, 'rgba(255,255,255,0.75)'); circle(ctx, 3.2, -2, 0.8, 'rgba(255,255,255,0.75)');
      ellipse(ctx, 0, 0.2, 1, 3.6, '#5b3a29');
      ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(0, -3.2); ctx.quadraticCurveTo(-2.2, -5.4, -3.4, -5.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -3.2); ctx.quadraticCurveTo(2.2, -5.4, 3.4, -5.6); ctx.stroke();
      break;
    }
    case 'bee': {
      ellipse(ctx, 0, 0.8, 3.9, 3, c);
      ctx.fillStyle = '#5b3a29'; ctx.fillRect(-1.9, -1.9, 1.5, 5.4); ctx.fillRect(1.2, -1.9, 1.5, 5.4);
      ellipse(ctx, -1.2, -3, 2.7, 1.6, 'rgba(220,245,255,0.9)', -0.5);
      ellipse(ctx, 2, -3.2, 2.4, 1.45, 'rgba(220,245,255,0.9)', 0.5);
      circle(ctx, 3.1, 0.2, 0.45, '#22304a');
      break;
    }
    case 'flower': case 'tulip': {
      line(ctx, 0, 6.4, 0, 0.6, '#2e8b6e', 0.95);
      ellipse(ctx, -1.9, 3.4, 2, 1, '#57b368', -0.6); ellipse(ctx, 1.9, 4.4, 2, 1, '#3f9d63', 0.6);
      if (kind === 'tulip') {
        poly(ctx, [[-2.5, -3.6], [-1.2, -1.6], [0, -3.9], [1.2, -1.6], [2.5, -3.6], [2.1, 1.2], [-2.1, 1.2]], c);
      } else {
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; circle(ctx, Math.cos(a) * 2.5, -2.6 + Math.sin(a) * 2.5, 1.9, c); }
        circle(ctx, 0, -2.6, 1.8, '#ffd93d');
        circle(ctx, -0.6, -3, 0.32, '#8a5a00'); circle(ctx, 0.6, -3, 0.32, '#8a5a00');
      }
      break;
    }
    case 'mushroom': {
      ctx.fillStyle = '#fff7e6'; roundRect(ctx, -1.7, 0.4, 3.4, 5, 1.4); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0.8, 5.2, Math.PI, 0); ctx.closePath(); ctx.fillStyle = c; ctx.fill();
      circle(ctx, -2.5, -2.4, 1.05, '#ffffff'); circle(ctx, 1.6, -3.6, 1.25, '#ffffff'); circle(ctx, 3.4, -1.2, 0.8, '#ffffff');
      break;
    }
    case 'bush': {
      circle(ctx, -3, 1.6, 3.2, c); circle(ctx, 0, -0.8, 4, c); circle(ctx, 3.2, 1.6, 3.2, c); circle(ctx, 0, 2.4, 3.6, c);
      [[-2.2, -0.6], [1.8, -2.2], [3, 1.4], [-0.4, 2]].forEach(([dx, dy]) => circle(ctx, dx, dy, 0.7, '#ff8fab'));
      break;
    }
    case 'reed': {
      ctx.strokeStyle = c; ctx.lineWidth = 0.95;
      for (const dx of [-3, -1, 1.2, 3.2]) {
        ctx.beginPath(); ctx.moveTo(dx, 6.4); ctx.quadraticCurveTo(dx + 0.8, 0, dx + (dx < 0 ? -1.4 : 1.4), -5.4); ctx.stroke();
      }
      ctx.fillStyle = '#8a5a33'; roundRect(ctx, -1.9, -6.8, 1.5, 4, 0.75); ctx.fill();
      roundRect(ctx, 1.7, -6.2, 1.5, 3.6, 0.75); ctx.fill();
      break;
    }
    case 'umbrella': {
      if (v === 1) { // folded away
        poly(ctx, [[0, -6.4], [1.9, 3.4], [-1.9, 3.4]], c);
        line(ctx, 0, 3.4, 0, 6.6, '#8a5a33', 0.8);
        ctx.beginPath(); ctx.arc(0.9, 6.6, 0.95, Math.PI, 0, true); ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 0.8; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(0, 0.6, 6.8, Math.PI, 0); ctx.closePath(); ctx.fillStyle = c; ctx.fill();
        for (let i = 0; i < 4; i++) {
          ctx.beginPath(); ctx.arc(-5.1 + i * 3.4, 0.6, 1.7, Math.PI, 0, true);
          ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.55)' : c; ctx.fill();
        }
        line(ctx, 0, 0.6, 0, 7, '#8a5a33', 0.85);
        line(ctx, 0, -6.2, 0, -7.6, '#8a5a33', 0.7); circle(ctx, 0, -7.9, 0.7, '#ffd93d');
      }
      break;
    }
    case 'bench': {
      ctx.fillStyle = c;
      ctx.fillRect(-6, -2.6, 12, 1.3); ctx.fillRect(-6, -0.6, 12, 1.3); ctx.fillRect(-6.4, 1.8, 12.8, 1.5);
      line(ctx, -5, 3.3, -5, 6.2, '#5b3a29', 1); line(ctx, 5, 3.3, 5, 6.2, '#5b3a29', 1);
      if (v === 1) { ellipse(ctx, 0, -3.4, 5.6, 1.1, '#ffffff'); ellipse(ctx, 0, 1.4, 6, 1, '#ffffff'); }
      break;
    }
    case 'lamp': case 'lantern': {
      line(ctx, 0, 7, 0, -3.4, '#5b6b7a', 1);
      if (kind === 'lamp') {
        ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.quadraticCurveTo(0, -5.6, 2.4, -5.6); ctx.strokeStyle = '#5b6b7a'; ctx.lineWidth = 0.9; ctx.stroke();
        circle(ctx, 2.8, -4.6, 1.85, v === 1 ? '#ffe66d' : '#e8f6ff');
        if (v === 1) circle(ctx, 2.8, -4.6, 3.4, 'rgba(255,230,109,0.35)');
      } else {
        roundRect(ctx, -2.1, -5.6, 4.2, 5.6, 1.2); ctx.fillStyle = v === 1 ? '#ffe66d' : '#f2e3c6'; ctx.fill();
        ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 0.6; ctx.stroke();
        if (v === 1) circle(ctx, 0, -2.8, 4.6, 'rgba(255,230,109,0.32)');
        circle(ctx, 0, -2.8, 1, '#ff9f1c');
      }
      ctx.fillStyle = '#5b6b7a'; ctx.fillRect(-1.7, 6.6, 3.4, 1.1);
      break;
    }
    case 'fence': {
      ctx.fillStyle = c;
      for (let i = 0; i < 5; i++) {
        const fx = -6.4 + i * 3.2;
        poly(ctx, [[fx, 5.4], [fx, -3.4], [fx + 1, -4.8], [fx + 2, -3.4], [fx + 2, 5.4]], c);
      }
      ctx.fillRect(-7, -1.8, 14.4, 1.15); ctx.fillRect(-7, 2.2, 14.4, 1.15);
      break;
    }
    case 'sign': {
      line(ctx, 0, 7, 0, -2.6, '#8a5a33', 1.1);
      ctx.fillStyle = c;
      poly(ctx, [[-4.6, -5.8], [3.4, -5.8], [5.4, -3.9], [3.4, -2], [-4.6, -2]], c);
      poly(ctx, [[4.6, -1.2], [-3.4, -1.2], [-5.4, 0.7], [-3.4, 2.6], [4.6, 2.6]], '#d9a05b');
      circle(ctx, 0, -3.9, 0.75, '#fff7e6'); circle(ctx, 0, 0.7, 0.75, '#fff7e6');
      break;
    }
    case 'basket': {
      poly(ctx, [[-4.6, -0.6], [4.6, -0.6], [3.6, 5.2], [-3.6, 5.2]], c);
      ctx.strokeStyle = 'rgba(122,74,40,0.65)'; ctx.lineWidth = 0.55;
      for (const yy of [1.2, 3]) { ctx.beginPath(); ctx.moveTo(-4.2, yy); ctx.lineTo(4.2, yy); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, -0.6, 4.2, Math.PI, 0); ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 0.8; ctx.stroke();
      if (v === 1) { circle(ctx, -2.2, -1.4, 1.7, '#ff4d6d'); circle(ctx, 0.4, -2.1, 1.8, '#ffd93d'); circle(ctx, 2.8, -1.3, 1.6, '#06d6a0'); }
      break;
    }
    case 'barrel': {
      ctx.fillStyle = c; roundRect(ctx, -3.7, -4.6, 7.4, 10.4, 1.8); ctx.fill();
      ctx.strokeStyle = 'rgba(91,58,41,0.8)'; ctx.lineWidth = 0.85;
      for (const yy of [-2.2, 0.8, 3.8]) { ctx.beginPath(); ctx.moveTo(-3.8, yy); ctx.lineTo(3.8, yy); ctx.stroke(); }
      ellipse(ctx, 0, -4.6, 3.7, 1.15, '#d9a05b');
      break;
    }
    case 'bicycle': {
      ctx.strokeStyle = '#33415c'; ctx.lineWidth = 0.75;
      circle(ctx, -4.4, 3.6, 2.9); ctx.stroke();
      circle(ctx, 4.4, 3.6, 2.9); ctx.stroke();
      line(ctx, -4.4, 3.6, -0.8, -1.8, c, 0.95); line(ctx, -0.8, -1.8, 3.4, -1.4, c, 0.95);
      line(ctx, 3.4, -1.4, 4.4, 3.6, c, 0.95); line(ctx, -0.8, -1.8, 0.6, 3.6, c, 0.95);
      line(ctx, 0.6, 3.6, 4.4, 3.6, c, 0.8); line(ctx, -4.4, 3.6, 0.6, 3.6, c, 0.8);
      line(ctx, -2.2, -3, -0.4, -3, '#5b3a29', 1); line(ctx, 3.4, -1.4, 4, -3.2, '#33415c', 0.8);
      circle(ctx, 5.6, -0.6, 1.7, '#d9a05b');
      break;
    }
    case 'ladder': {
      line(ctx, -2.2, 6.6, -1.2, -6.6, c, 1.05); line(ctx, 2.2, 6.6, 3.2, -6.6, c, 1.05);
      for (let i = 0; i < 5; i++) { const yy = 4.4 - i * 2.7; line(ctx, -2 + i * 0.2, yy, 2.4 + i * 0.2, yy, c, 0.85); }
      break;
    }
    case 'campfire': {
      line(ctx, -3.6, 4.8, 3.6, 3.2, '#8a5a33', 1.5); line(ctx, -3.6, 3.2, 3.6, 4.8, '#7a4a28', 1.5);
      poly(ctx, [[0, -6.4], [3, 1.8], [1.2, 4], [-1.6, 4], [-3.2, 1.4]], '#ff6b35');
      poly(ctx, [[0, -3.6], [1.9, 2.2], [-1.9, 2.2]], '#ffd93d');
      circle(ctx, -2.6, -3.4, 0.55, '#ffb703'); circle(ctx, 2.8, -4.6, 0.5, '#ffb703'); circle(ctx, 0.6, -7.6, 0.45, '#ffb703');
      break;
    }
    case 'sled': {
      ctx.strokeStyle = c; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-6, 4.6); ctx.lineTo(4.6, 4.6); ctx.quadraticCurveTo(7, 4.4, 6.8, 1.8); ctx.stroke();
      ctx.fillStyle = c; ctx.fillRect(-5.4, 1.2, 10.4, 1.35);
      line(ctx, -4, 2.6, -4, 4.6, '#8a5a33', 0.9); line(ctx, 3.4, 2.6, 3.4, 4.6, '#8a5a33', 0.9);
      ctx.fillStyle = '#ffd93d'; ctx.fillRect(-3.4, -0.6, 6.4, 1.8);
      break;
    }
    case 'flag': {
      line(ctx, -2.6, 7, -2.6, -7, '#8a5a33', 0.95);
      ctx.beginPath(); ctx.moveTo(-2.6, -7);
      ctx.quadraticCurveTo(1.6, -8.2, 5.8, -6.2);
      ctx.quadraticCurveTo(1.6, -4.6, -2.6, -3.4);
      ctx.closePath(); ctx.fillStyle = c; ctx.fill();
      circle(ctx, -2.6, -7.4, 0.85, '#ffd93d');
      break;
    }
    case 'rock': {
      poly(ctx, [[-5.4, 4.2], [-3.8, -1.4], [-0.6, -4.2], [3.4, -2.8], [5.6, 4.2]], c);
      poly(ctx, [[-0.6, -4.2], [3.4, -2.8], [1.4, 4.2], [-2, 4.2]], 'rgba(255,255,255,0.35)');
      break;
    }
    case 'shell': {
      ctx.beginPath(); ctx.arc(0, 2.6, 5.2, Math.PI, 0); ctx.closePath(); ctx.fillStyle = c; ctx.fill();
      ctx.strokeStyle = 'rgba(190,90,140,0.6)'; ctx.lineWidth = 0.6;
      for (const a of [-2.6, -2, -1.57, -1.15, -0.55]) line(ctx, 0, 2.6, Math.cos(a) * 5.2, 2.6 + Math.sin(a) * 5.2, 'rgba(190,90,140,0.6)', 0.6);
      break;
    }
    case 'starfish': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * TAU;
        const r = i % 2 ? 2.5 : 5.6;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fillStyle = c; ctx.fill();
      circle(ctx, 0, 0, 0.8, '#fff1e6');
      [[0, -3.4], [-3.2, 1.4], [3.2, 1.4]].forEach(([dx, dy]) => circle(ctx, dx, dy, 0.55, '#fff1e6'));
      break;
    }
    default: {
      circle(ctx, 0, 0, 4.4, c);
      circle(ctx, -1.4, -1, 0.6, '#22304a'); circle(ctx, 1.4, -1, 0.6, '#22304a');
    }
  }
  ctx.restore();
}

// Resolve what an object looks like on one side: side 0 is this season,
// side 1 is next season with the difference applied. Returns null when
// the object is absent on that side (gone, or not yet arrived).
export function objectOnSide(obj, side) {
  const d = obj.d;
  if (!d) return { kind: obj.k, x: obj.x, y: obj.y, s: obj.s, c: obj.c, v: 0 };
  if (side === 0) {
    if (d.show) return null;
    return { kind: obj.k, x: obj.x, y: obj.y, s: obj.s, c: obj.c, v: 0 };
  }
  if (d.hide) return null;
  return {
    kind: d.k || obj.k,
    x: obj.x + (d.dx || 0),
    y: obj.y + (d.dy || 0),
    s: obj.s * (d.s || 1),
    c: d.c || obj.c,
    v: d.v || 0,
  };
}

// Draw a whole panel into the current transform (caller sets origin and
// scale so panel units map to pixels). Sorted by y so nearer objects
// overlap farther ones the same way in both seasons.
export function drawPanel(ctx, scene, season, side) {
  drawBackground(ctx, scene, season);
  const sorted = [...scene.objects].sort((a, b) => a.y - b.y);
  for (const obj of sorted) {
    const view = objectOnSide(obj, side);
    if (view) drawObject(ctx, view.kind, view.x, view.y, view.s, view.c, view.v);
  }
}
