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
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}
// A puffy storybook cloud with a shaded belly and a bright top, so the
// sky has volume instead of flat white blobs.
function puffCloud(ctx, x, y, s, tint = '#ffffff') {
  ellipse(ctx, x, y + s * 0.34, s * 1.25, s * 0.42, 'rgba(120,170,220,0.35)');
  circle(ctx, x - s * 0.72, y + s * 0.12, s * 0.55, tint);
  circle(ctx, x, y - s * 0.28, s * 0.78, tint);
  circle(ctx, x + s * 0.74, y + s * 0.1, s * 0.52, tint);
  ellipse(ctx, x, y + s * 0.3, s * 1.18, s * 0.4, tint);
  ellipse(ctx, x - s * 0.2, y - s * 0.42, s * 0.42, s * 0.2, 'rgba(255,255,255,0.95)');
}
// Tiny distant pine silhouettes riding a hill crest: instant depth.
function crestPines(ctx, seed, baseY, color, snow) {
  const r = rng(seed);
  for (let i = 0; i < 13; i++) {
    const x = 2 + r() * 96, y = baseY + Math.sin(x * 0.09 + 3) * -2.4 + r() * 2.2, s = 1.5 + r() * 1.7;
    poly(ctx, [[x, y - s * 2.1], [x + s * 0.85, y], [x - s * 0.85, y]], color);
    poly(ctx, [[x, y - s * 1.45], [x + s * 1.05, y + s * 0.5], [x - s * 1.05, y + s * 0.5]], color);
    if (snow) ellipse(ctx, x, y - s * 1.95, s * 0.42, s * 0.2, '#ffffff');
  }
}
// Grass tufts / flower dots / leaf piles / snow sparkle on the ground.
function groundDetail(ctx, season, waterY) {
  const r = rng(1234 + season * 77);
  const yTop = waterY && waterY > 60 ? 58 : 66;
  for (let i = 0; i < 46; i++) {
    const x = 1.5 + r() * 97, y = yTop + r() * (99 - yTop), s = 0.7 + r() * 1.1;
    if (season === 3) { // sparkle + drift shadow
      ellipse(ctx, x, y, s * 2.1, s * 0.5, 'rgba(150,200,245,0.35)');
      circle(ctx, x + s, y - s * 0.4, 0.32, '#ffffff');
    } else if (season === 2) { // fallen-leaf piles
      const cols = ['#e8762d', '#d94f30', '#f2a65a', '#ffb84d'];
      ellipse(ctx, x, y, s * 1.7, s * 0.62, cols[i % 4]);
      ellipse(ctx, x - s * 0.5, y - s * 0.35, s * 0.8, s * 0.4, cols[(i + 2) % 4]);
    } else { // grass blades + candy flower dots
      ctx.strokeStyle = season === 0 ? '#57b368' : '#2e9e63'; ctx.lineWidth = 0.42; ctx.lineCap = 'round';
      for (const dx of [-0.7, 0, 0.7]) {
        ctx.beginPath(); ctx.moveTo(x + dx * s, y);
        ctx.quadraticCurveTo(x + dx * s * 1.4, y - s * 1.2, x + dx * s * 1.9, y - s * 1.9); ctx.stroke();
      }
      if (i % 3 === 0) {
        const cols = ['#ff6bcb', '#ffd93d', '#ffffff', '#ff8fab'];
        circle(ctx, x, y - s * 2, 0.62, cols[i % 4]); circle(ctx, x, y - s * 2, 0.26, '#ffb703');
      }
    }
  }
  // Footprints wandering up the path in snow; paw prints otherwise.
  if (season === 3) {
    ctx.fillStyle = 'rgba(140,190,240,0.55)';
    for (let i = 0; i < 7; i++) {
      const t = i / 6, x = 45 + Math.sin(t * 5) * 4 + (i % 2 ? 1.6 : -1.6), y = 97 - t * 26;
      ellipse(ctx, x, y, 1.05, 1.5, 'rgba(140,190,240,0.55)', i % 2 ? 0.3 : -0.3);
    }
  }
}

const WATER_BIOMES = { harbor: 62, pond: 64, beach: 30, mountain: 70, oasis: 78 };

// One panel background as a layered diorama: gradient sky with textured
// clouds and distant birds, two hill/skyline layers with pine crests,
// a detailed ground (stepping-stone path, tufts, leaf piles, drifts),
// sparkling water where the biome has it, season weather on top. The
// season palette shifts for free; none of this is a counted difference.
export function drawBackground(ctx, scene, season) {
  const [skyTop, skyBot, far, near, ground] = PALETTES[season];
  const sky = ctx.createLinearGradient(0, 0, 0, 100);
  sky.addColorStop(0, skyTop); sky.addColorStop(0.55, skyBot); sky.addColorStop(1, ground);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 100, 100);
  // Warm sun-glow wash (top right) / cool winter glow: light, not an object.
  const glow = ctx.createRadialGradient(88, 10, 2, 88, 10, 46);
  glow.addColorStop(0, season === 3 ? 'rgba(255,244,200,0.55)' : 'rgba(255,214,110,0.6)');
  glow.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 100, 62);
  // Background clouds + tiny distant birds fill the sky in both seasons.
  puffCloud(ctx, 16, 9, 4.6, season === 3 ? '#f2f9ff' : '#ffffff');
  puffCloud(ctx, 58, 6.5, 3.6, season === 3 ? '#eaf5ff' : '#ffffff');
  puffCloud(ctx, 84, 26, 3.1, season === 3 ? '#f2f9ff' : '#fff7ea');
  ctx.strokeStyle = 'rgba(51,65,92,0.45)'; ctx.lineWidth = 0.5; ctx.lineCap = 'round';
  for (const [bx, by, bs] of [[38, 12, 1.6], [46, 16, 1.2], [70, 13, 1.4]]) {
    ctx.beginPath(); ctx.arc(bx - bs, by, bs, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.beginPath(); ctx.arc(bx + bs, by, bs, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  }

  // Far ridge: snow-capped mountains, a rooftop skyline with lit
  // windows, or rolling hills — each with a lighter crest line.
  ctx.fillStyle = far;
  ctx.beginPath(); ctx.moveTo(0, 60);
  if (scene.biome === 'mountain') {
    [[0, 60], [14, 30], [26, 50], [40, 24], [54, 48], [68, 28], [82, 50], [100, 34], [100, 60]]
      .forEach(([x, y]) => ctx.lineTo(x, y));
  } else if (scene.biome === 'street' || scene.biome === 'snowvillage' || scene.biome === 'market') {
    [[0, 60], [0, 42], [12, 42], [18, 34], [26, 42], [40, 42], [47, 33], [55, 42], [70, 42], [77, 35], [85, 42], [100, 42], [100, 60]]
      .forEach(([x, y]) => ctx.lineTo(x, y));
  } else {
    for (let x = 0; x <= 100; x += 4) ctx.lineTo(x, 50 - Math.sin(x * 0.11 + 1) * 7 - Math.sin(x * 0.031) * 4);
    ctx.lineTo(100, 60);
  }
  ctx.closePath(); ctx.fill();
  if (scene.biome === 'mountain') {
    for (const [px, py] of [[14, 30], [40, 24], [68, 28], [100, 34]])
      poly(ctx, [[px - 4.6, py + 6.4], [px, py], [px + 4.6, py + 6.4], [px + 1.8, py + 4.6], [px, py + 6.8], [px - 2, py + 4.4]], '#ffffff');
  } else if (scene.biome === 'street' || scene.biome === 'snowvillage' || scene.biome === 'market') {
    const r = rng(88);
    for (let i = 0; i < 26; i++) // skyline windows, some lit
      ctx.fillStyle = r() > 0.45 ? 'rgba(255,230,140,0.95)' : 'rgba(255,255,255,0.55)',
        ctx.fillRect(2 + r() * 95, 44 + r() * 12, 1.7, 2.3);
    if (season === 3) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(0, 41.2, 100, 1.5); }
  } else {
    crestPines(ctx, 555, 52, season === 3 ? '#8fc6e8' : season === 2 ? '#c96a35' : '#5cb56e', season === 3);
  }

  // Near hill band with a soft crest highlight, then the ground proper.
  ctx.fillStyle = near;
  ctx.beginPath(); ctx.moveTo(0, 68);
  for (let x = 0; x <= 100; x += 4) ctx.lineTo(x, 65 - Math.sin(x * 0.09 + 3) * 3);
  ctx.lineTo(100, 100); ctx.lineTo(0, 100); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let x = 0; x <= 100; x += 4) { const y = 65 - Math.sin(x * 0.09 + 3) * 3; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.stroke();
  const gGrad = ctx.createLinearGradient(0, 74, 0, 100);
  gGrad.addColorStop(0, ground); gGrad.addColorStop(1, season === 3 ? '#e3f2ff' : ground);
  ctx.fillStyle = gGrad;
  ctx.beginPath(); ctx.moveTo(0, 80);
  for (let x = 0; x <= 100; x += 4) ctx.lineTo(x, 78 - Math.sin(x * 0.07) * 2.4);
  ctx.lineTo(100, 100); ctx.lineTo(0, 100); ctx.closePath(); ctx.fill();

  // Water where the biome has it; winter freezes it pale with cracks.
  const waterY = WATER_BIOMES[scene.biome];
  if (waterY) {
    const frozen = season === 3;
    const grad = ctx.createLinearGradient(0, waterY, 0, 100);
    grad.addColorStop(0, frozen ? '#e8f6ff' : '#6fe0f7');
    grad.addColorStop(1, frozen ? '#bfe6ff' : '#0e8fc0');
    ctx.fillStyle = grad;
    if (scene.biome === 'beach') ctx.fillRect(0, waterY, 100, 26);
    else if (scene.biome === 'oasis') ellipse(ctx, 50, 86, 30, 11, grad);
    else { roundRect(ctx, 2, waterY, 96, 100 - waterY, 4); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.6;
    for (let i = 0; i < 7; i++) {
      const y = waterY + 4 + i * ((96 - waterY) / 7);
      ctx.beginPath();
      for (let x = 4; x < 96; x += 4) ctx.lineTo(x, y + Math.sin(x * 0.5 + i * 2) * 0.7);
      ctx.stroke();
    }
    scatter(ctx, 31, 26, waterY + 2, 98, 'rgba(255,255,255,0.85)', 0.42); // sparkle
    if (frozen) {
      ctx.strokeStyle = 'rgba(120,180,230,0.7)'; ctx.lineWidth = 0.5;
      for (const [cx, cy] of [[24, waterY + 12], [66, waterY + 20], [44, waterY + 27]]) {
        ctx.beginPath(); ctx.moveTo(cx - 7, cy); ctx.lineTo(cx, cy + 2.4); ctx.lineTo(cx + 8, cy - 1.6); ctx.stroke();
      }
    }
    if (scene.biome === 'beach') {
      ctx.fillStyle = '#ffe3a3'; ctx.fillRect(0, 54, 100, 46);
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(0, 54, 100, 2.2); // foam line
      scatter(ctx, 19, 40, 58, 98, 'rgba(217,160,91,0.6)', 0.5);
    }
  }

  // Winding stepping-stone path for land biomes.
  if (!waterY || scene.biome === 'pond') {
    ctx.strokeStyle = season === 3 ? 'rgba(190,220,250,0.9)' : 'rgba(242,213,160,0.95)';
    ctx.lineWidth = 6.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(44, 101);
    ctx.bezierCurveTo(40, 86, 58, 80, 52, 67);
    ctx.stroke();
    const stones = [[44, 97], [43, 90], [47, 84], [53, 78], [52, 71]];
    for (const [sx, sy] of stones) {
      ellipse(ctx, sx, sy + 0.5, 3.1, 1.25, 'rgba(120,90,60,0.28)');
      ellipse(ctx, sx, sy, 3.1, 1.3, season === 3 ? '#ffffff' : '#e8d9bd');
      ellipse(ctx, sx - 0.8, sy - 0.4, 1.5, 0.55, 'rgba(255,255,255,0.8)');
    }
  }

  groundDetail(ctx, season, waterY);

  // Season weather in the air: blossom, drifting leaves, snowfall.
  if (season === 3) scatter(ctx, 41, 70, 3, 94, 'rgba(255,255,255,0.95)', 0.62);
  if (season === 0) scatter(ctx, 97, 34, 8, 72, 'rgba(255,150,200,0.9)', 0.66);
  if (season === 2) {
    const r = rng(53);
    for (let i = 0; i < 26; i++) {
      const x = r() * 100, y = 10 + r() * 76;
      ellipse(ctx, x, y, 1.15, 0.6, ['#e8762d', '#d94f30', '#ffb84d'][i % 3], r() * 3);
    }
  }
  if (season === 1) scatter(ctx, 71, 22, 14, 66, 'rgba(255,255,255,0.75)', 0.5);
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
      circle(ctx, 0, 0, 6.4, 'rgba(255,214,110,0.35)');
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU, long = i % 2 === 0;
        line(ctx, Math.cos(a) * 4.7, Math.sin(a) * 4.7,
          Math.cos(a) * (long ? 7 : 5.9), Math.sin(a) * (long ? 7 : 5.9), '#ffb703', 1.15);
      }
      circle(ctx, 0, 0, 4.4, c);
      ellipse(ctx, -1.4, -1.7, 1.9, 1.2, 'rgba(255,255,255,0.55)', -0.5);
      circle(ctx, -2.5, 0.9, 0.85, 'rgba(255,143,171,0.85)'); circle(ctx, 2.5, 0.9, 0.85, 'rgba(255,143,171,0.85)');
      circle(ctx, -1.3, -0.7, 0.52, '#8a5a00'); circle(ctx, 1.3, -0.7, 0.52, '#8a5a00');
      ctx.beginPath(); ctx.arc(0, 0.5, 1.8, 0.3, Math.PI - 0.3); ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 0.65; ctx.lineCap = 'round'; ctx.stroke();
      break;
    }
    case 'cloud': {
      puffCloud(ctx, 0, 0, 4.6, c);
      circle(ctx, -1.2, 0.2, 0.42, 'rgba(51,65,92,0.55)'); circle(ctx, 1.2, 0.2, 0.42, 'rgba(51,65,92,0.55)');
      ctx.beginPath(); ctx.arc(0, 0.7, 1.15, 0.35, Math.PI - 0.35);
      ctx.strokeStyle = 'rgba(51,65,92,0.55)'; ctx.lineWidth = 0.5; ctx.lineCap = 'round'; ctx.stroke();
      circle(ctx, -2.6, 1, 0.7, 'rgba(255,183,213,0.8)'); circle(ctx, 2.6, 1, 0.7, 'rgba(255,183,213,0.8)');
      break;
    }
    case 'tree': {
      const icy = ['#cfe9fb', '#d8efff', '#eaf3ff'].includes(c);
      // Tapered trunk with roots and bark shading, both seasons.
      poly(ctx, [[-1.5, 6.6], [-0.75, -0.6], [0.75, -0.6], [1.5, 6.6], [0.6, 6.6], [0, 5.4], [-0.6, 6.6]], '#8a5a33');
      line(ctx, -0.35, 5.8, -0.3, 0.4, 'rgba(91,58,41,0.65)', 0.55);
      if (icy) {
        // WINTER TREE: bare branching limbs dusted with snow — never a
        // pale outline scribble. Branches fork twice, snow sits on top.
        const branch = (x, y, ang, len, w, depth) => {
          const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
          line(ctx, x, y, ex, ey, '#7a4a28', w);
          line(ctx, x, y - w * 0.32, ex, ey - w * 0.32, '#ffffff', w * 0.52); // snow on top edge
          if (depth <= 0) { circle(ctx, ex, ey - 0.3, 0.85, '#ffffff'); return; }
          branch(ex, ey, ang - 0.52, len * 0.68, w * 0.66, depth - 1);
          branch(ex, ey, ang + 0.42, len * 0.72, w * 0.66, depth - 1);
        };
        branch(0, 0.6, -Math.PI / 2 - 0.62, 4.6, 1.5, 2);
        branch(0, 0.2, -Math.PI / 2 + 0.58, 4.8, 1.5, 2);
        branch(0, -0.4, -Math.PI / 2 + 0.05, 5.4, 1.7, 2);
        ellipse(ctx, 0, 6.4, 3.4, 1, '#ffffff'); // snow mound at the roots
        circle(ctx, -3.9, -3.4, 0.62, '#ff4d6d'); circle(ctx, 4.1, -2.6, 0.62, '#ff4d6d'); // last berries
        break;
      }
      // Leafy canopy: scalloped layers, shaded belly, lit crown, speckles.
      const blobs = [[0, -3.4, 4.9], [-3.9, -0.6, 3.6], [3.9, -0.6, 3.6], [-2, 1.6, 3.4], [2.1, 1.6, 3.4], [0, 0.2, 4]];
      for (const [bx, by, br] of blobs) circle(ctx, bx, by + 0.55, br, 'rgba(0,0,0,0.16)');
      for (const [bx, by, br] of blobs) circle(ctx, bx, by, br, c);
      ellipse(ctx, -1.7, -4.6, 2.7, 1.6, 'rgba(255,255,255,0.38)', -0.45);
      const speck = [[-3.4, -2.2], [2.8, -4.4], [4.3, 0.8], [-4.6, 1.2], [0.6, -1.8], [-1.4, 2.4], [3, 2.6]];
      for (const [sx, sy] of speck) ellipse(ctx, sx, sy, 0.85, 0.5, 'rgba(255,255,255,0.35)', 0.6);
      if (v === 2) { // fruit / blossom, glossy
        for (const [dx, dy] of [[-2.6, -3.6], [1.8, -5.2], [3.6, -0.8], [-4, 0.8], [0.4, -1.6], [2.4, 2], [-1.8, 0.6]]) {
          circle(ctx, dx, dy, 0.95, '#ff4d6d'); circle(ctx, dx - 0.3, dy - 0.32, 0.32, '#ffffff');
        }
      }
      break;
    }
    case 'pine': {
      poly(ctx, [[-1.1, 6.8], [-0.6, 3], [0.6, 3], [1.1, 6.8]], '#7a4a28');
      const tiers = [[-7.8, 3.3, -2.6], [-5, 4.5, 0.6], [-2, 5.6, 4.2]];
      for (const [top, half, bot] of tiers) {
        poly(ctx, [[0, top], [half, bot], [half * 0.55, bot - 0.9], [0, bot - 0.2], [-half * 0.55, bot - 0.9], [-half, bot]], c);
        poly(ctx, [[0, top], [half, bot], [0, bot - 0.2]], 'rgba(0,0,0,0.14)'); // shaded side
        ellipse(ctx, -half * 0.34, (top + bot) / 2, half * 0.3, 0.55, 'rgba(255,255,255,0.3)', -0.7);
      }
      circle(ctx, 0, -8, 0.8, '#ffd93d');
      if (v === 1) { // snow resting on every tier ledge
        ellipse(ctx, 0, -7.3, 1.6, 0.75, '#fff'); ellipse(ctx, -2.4, -1.9, 2.1, 0.85, '#fff');
        ellipse(ctx, 2.7, 1.4, 2.3, 0.9, '#fff'); ellipse(ctx, -3.2, 3.9, 2.2, 0.85, '#fff');
        ellipse(ctx, 0, 6.6, 3.6, 0.95, '#ffffff');
      }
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
      // Chimney with curling smoke puffs (cosy in every season).
      ctx.fillStyle = '#c96f5a'; ctx.fillRect(3.1, -6.8, 1.7, 3.4);
      ctx.fillStyle = '#a8563f'; ctx.fillRect(2.9, -7.1, 2.1, 0.7);
      circle(ctx, 4.1, -8.2, 0.95, 'rgba(255,255,255,0.92)');
      circle(ctx, 5.1, -9.4, 1.25, 'rgba(255,255,255,0.8)');
      circle(ctx, 6.5, -10.4, 1.55, 'rgba(255,255,255,0.62)');
      // Walls with side shading + stone foundation.
      ctx.fillStyle = c; roundRect(ctx, -5.2, -1.8, 10.4, 7.9, 0.7); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(2.4, -1.8, 2.8, 7.9);
      ctx.fillStyle = '#cbb59a'; ctx.fillRect(-5.2, 5.2, 10.4, 0.9);
      // Roof: shingled, overhanging, scalloped eaves; snow cap in winter.
      poly(ctx, [[-6.6, -1.7], [0, -7.6], [6.6, -1.7], [5.6, -1.7], [0, -6.4], [-5.6, -1.7]], '#e63946');
      poly(ctx, [[0, -7.6], [6.6, -1.7], [5.6, -1.7], [0, -6.4]], 'rgba(0,0,0,0.16)');
      ctx.strokeStyle = 'rgba(146,32,44,0.55)'; ctx.lineWidth = 0.42;
      for (const t of [0.32, 0.58, 0.82]) {
        ctx.beginPath(); ctx.moveTo(-6.6 * t - 0.4, -7.6 + 5.9 * t + 1.2); ctx.lineTo(6.6 * t + 0.4, -7.6 + 5.9 * t + 1.2); ctx.stroke();
      }
      for (let i = 0; i < 7; i++) circle(ctx, -5.7 + i * 1.9, -1.55, 0.95, i % 2 ? '#d92f42' : '#ef476f');
      if (v === 1) { // thick snow blanket + icicles
        poly(ctx, [[-6.6, -1.9], [0, -7.9], [6.6, -1.9], [5.2, -2.5], [0, -6.7], [-5.2, -2.5]], '#ffffff');
        ellipse(ctx, 0, -7.7, 1.7, 0.75, '#ffffff');
        for (const ix of [-4.6, -2.2, 2.4, 4.8]) poly(ctx, [[ix - 0.42, -1.7], [ix + 0.42, -1.7], [ix, 0.1]], '#cfeeff');
      }
      // Arched door with wreath, glowing cross windows, flower boxes.
      ctx.fillStyle = '#8a5a33';
      ctx.beginPath(); ctx.moveTo(-1.45, 6.1); ctx.lineTo(-1.45, 2.2);
      ctx.arc(0, 2.2, 1.45, Math.PI, 0); ctx.lineTo(1.45, 6.1); ctx.closePath(); ctx.fill();
      circle(ctx, 0.85, 4.1, 0.36, '#ffd93d');
      ctx.strokeStyle = '#2e8b6e'; ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.arc(0, 2.5, 0.95, 0, TAU); ctx.stroke();
      circle(ctx, 0, 1.6, 0.34, '#ff4d6d'); circle(ctx, -0.85, 3, 0.3, '#ff4d6d'); circle(ctx, 0.85, 3, 0.3, '#ffd93d');
      for (const wx of [-4.35, 2.05]) {
        if (v === 1 || v === 2) circle(ctx, wx + 1.15, 1.15, 2.5, 'rgba(255,230,140,0.4)'); // lit glow
        ctx.fillStyle = v === 0 ? '#bdefff' : '#ffe66d';
        roundRect(ctx, wx, 0, 2.3, 2.3, 0.4); ctx.fill();
        ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 0.48;
        roundRect(ctx, wx, 0, 2.3, 2.3, 0.4); ctx.stroke();
        line(ctx, wx + 1.15, 0, wx + 1.15, 2.3, '#8a5a33', 0.42);
        line(ctx, wx, 1.15, wx + 2.3, 1.15, '#8a5a33', 0.42);
        ctx.fillStyle = '#a9714b'; ctx.fillRect(wx - 0.25, 2.45, 2.8, 0.85); // flower box
        const blooms = v === 1 ? ['#ffffff', '#eaf6ff', '#ffffff'] : ['#ff6bcb', '#ef476f', '#ffd93d'];
        blooms.forEach((b, i) => circle(ctx, wx + 0.35 + i * 0.85, 2.35, 0.52, b));
      }
      if (v === 2) circle(ctx, 0, -4.9, 1.05, '#ffd93d'); // spring gable medallion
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
      // Giant glossy jack-o'-lantern: ribbed, glowing grin, curly vine.
      ellipse(ctx, 0, 1, 5.6, 4.7, c);
      ellipse(ctx, -2.9, 1, 2.7, 4.55, 'rgba(255,255,255,0.16)');
      ellipse(ctx, 2.9, 1, 2.7, 4.55, 'rgba(0,0,0,0.13)');
      ctx.strokeStyle = 'rgba(146,64,14,0.6)'; ctx.lineWidth = 0.55;
      ellipse(ctx, 0, 1, 3.1, 4.7); ctx.stroke();
      ellipse(ctx, 0, 1, 5.6, 4.7); ctx.stroke();
      ellipse(ctx, -1.9, -1.6, 1.7, 1, 'rgba(255,255,255,0.45)', -0.5);
      ctx.strokeStyle = '#2e8b6e'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.quadraticCurveTo(0.4, -5.6, 1.7, -6.2); ctx.stroke();
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.arc(3.1, -5.6, 1.25, Math.PI, Math.PI * 2.6); ctx.stroke(); // vine curl
      ellipse(ctx, -2.6, -3.6, 2, 1.05, '#57b368', -0.5); // leaf
      // Glowing carved face.
      circle(ctx, 0, 1.4, 3.4, 'rgba(255,214,110,0.35)');
      poly(ctx, [[-3.1, -1], [-1.2, -1], [-2.15, 0.7]], '#ffd93d');
      poly(ctx, [[1.2, -1], [3.1, -1], [2.15, 0.7]], '#ffd93d');
      poly(ctx, [[-0.65, 1.2], [0.65, 1.2], [0, 2.2]], '#ffd93d');
      ctx.beginPath(); ctx.arc(0, 2.1, 2.9, 0.25, Math.PI - 0.25);
      ctx.strokeStyle = '#ffd93d'; ctx.lineWidth = 1.15; ctx.stroke();
      ctx.fillStyle = c;
      ctx.fillRect(-1.7, 4.15, 1.05, 1.1); ctx.fillRect(0.75, 4.3, 1.05, 1.05); // grin teeth
      break;
    }
    case 'snowman': {
      // Big friendly snowman: shaded snowballs, striped scarf, twig
      // fingers, carrot nose, blush — readable on white ground.
      circle(ctx, 0, 3.6, 4.4, c); circle(ctx, 0, -1.9, 3.3, c);
      ellipse(ctx, 1.7, 4.6, 2.6, 3.2, 'rgba(140,190,240,0.35)');
      ellipse(ctx, 1.3, -1.1, 1.9, 2.4, 'rgba(140,190,240,0.32)');
      ellipse(ctx, -1.5, -3.4, 1.5, 0.95, 'rgba(255,255,255,0.95)', -0.5);
      ctx.strokeStyle = '#a8d4f0'; ctx.lineWidth = 0.62;
      ctx.beginPath(); ctx.arc(0, 3.6, 4.4, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -1.9, 3.3, 0, TAU); ctx.stroke();
      circle(ctx, -1.15, -2.8, 0.5, '#33415c'); circle(ctx, 1.15, -2.8, 0.5, '#33415c');
      circle(ctx, -1.32, -2.98, 0.17, '#fff'); circle(ctx, 0.98, -2.98, 0.17, '#fff');
      poly(ctx, [[0, -2], [4.1, -1.35], [0, -0.85]], '#f07d1a');
      line(ctx, 1.2, -1.72, 1.5, -1.28, 'rgba(146,64,14,0.7)', 0.4);
      circle(ctx, -2.15, -1.5, 0.78, 'rgba(255,143,171,0.85)'); circle(ctx, 2.15, -1.5, 0.78, 'rgba(255,143,171,0.85)');
      ctx.beginPath(); ctx.arc(0, -1.15, 1.5, 0.4, Math.PI - 0.4);
      ctx.strokeStyle = '#33415c'; ctx.lineWidth = 0.55; ctx.lineCap = 'round'; ctx.stroke();
      // Striped scarf with fringe.
      ctx.fillStyle = '#e63946'; roundRect(ctx, -3, 0.35, 6, 1.6, 0.8); ctx.fill();
      ctx.fillStyle = '#ffd93d';
      for (const sx of [-2.1, -0.4, 1.3]) ctx.fillRect(sx, 0.35, 0.85, 1.6);
      ctx.fillStyle = '#e63946'; roundRect(ctx, 1.5, 1.7, 1.6, 3.4, 0.5); ctx.fill();
      ctx.fillStyle = '#ffd93d'; ctx.fillRect(1.5, 3.1, 1.6, 0.8);
      ctx.strokeStyle = '#e63946'; ctx.lineWidth = 0.45;
      for (const fx of [1.75, 2.3, 2.85]) line(ctx, fx, 5.1, fx, 5.95, '#e63946', 0.45);
      circle(ctx, -0.9, 3.2, 0.52, '#33415c'); circle(ctx, -0.9, 4.9, 0.52, '#33415c');
      if (v !== 1) { // top hat with a candy band
        ctx.fillStyle = '#33415c'; roundRect(ctx, -2.45, -7.5, 4.9, 2.7, 0.5); ctx.fill();
        ctx.fillStyle = '#ff4d6d'; ctx.fillRect(-2.45, -5.6, 4.9, 0.95);
        ctx.fillStyle = '#33415c'; ellipse(ctx, 0, -4.75, 3.7, 0.85, '#33415c');
        ellipse(ctx, 0, -7.55, 2.45, 0.6, '#46586e');
      }
      // Twig arms with finger forks, one waving.
      line(ctx, -3, 2.2, -6.8, -0.4, '#8a5a33', 0.8);
      line(ctx, -6.8, -0.4, -7.9, -1.7, '#8a5a33', 0.55); line(ctx, -6.8, -0.4, -8.1, 0.3, '#8a5a33', 0.55);
      line(ctx, 3, 2.2, 6.8, -1.8, '#8a5a33', 0.8);
      line(ctx, 6.8, -1.8, 7.7, -3.2, '#8a5a33', 0.55); line(ctx, 6.8, -1.8, 8.2, -1.4, '#8a5a33', 0.55);
      break;
    }
    case 'kite': {
      // Big diamond kite with a face and a long bow tail.
      poly(ctx, [[0, -6.2], [4.5, 0], [0, 6.2], [-4.5, 0]], c);
      poly(ctx, [[0, -6.2], [4.5, 0], [0, 0]], 'rgba(255,255,255,0.5)');
      poly(ctx, [[0, 6.2], [-4.5, 0], [0, 0]], 'rgba(0,0,0,0.15)');
      poly(ctx, [[0, -6.2], [-4.5, 0], [0, 0]], '#ffd93d');
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 0.55;
      ctx.beginPath(); ctx.moveTo(0, -6.2); ctx.lineTo(0, 6.2); ctx.moveTo(-4.5, 0); ctx.lineTo(4.5, 0); ctx.stroke();
      circle(ctx, -1.05, -1.5, 0.46, '#33415c'); circle(ctx, 1.05, -1.5, 0.46, '#33415c');
      ctx.beginPath(); ctx.arc(0, -0.75, 1.25, 0.35, Math.PI - 0.35);
      ctx.strokeStyle = '#33415c'; ctx.lineWidth = 0.55; ctx.lineCap = 'round'; ctx.stroke();
      circle(ctx, -2.2, -0.5, 0.65, 'rgba(255,143,171,0.9)'); circle(ctx, 2.2, -0.5, 0.65, 'rgba(255,143,171,0.9)');
      ctx.strokeStyle = '#8d99ae'; ctx.lineWidth = 0.55;
      ctx.beginPath(); ctx.moveTo(0, 6.2); ctx.quadraticCurveTo(3, 9.6, -0.8, 13.2); ctx.stroke();
      const bows = [[1.9, 8.6, '#ffd93d'], [0.7, 11, '#06d6a0'], [-0.5, 13.1, '#ff6bcb']];
      for (const [dx, dy, bc] of bows) {
        poly(ctx, [[dx, dy], [dx - 1.5, dy - 0.95], [dx - 1.5, dy + 0.95]], bc);
        poly(ctx, [[dx, dy], [dx + 1.5, dy - 0.95], [dx + 1.5, dy + 0.95]], bc);
        circle(ctx, dx, dy, 0.45, '#ffffff');
      }
      break;
    }
    case 'balloon': {
      // Striped festival balloon with a scalloped skirt and sandbags.
      ellipse(ctx, 0, -2.6, 4.9, 5.7, c);
      ellipse(ctx, 0, -2.6, 3.1, 5.7, 'rgba(255,255,255,0.42)');
      ellipse(ctx, 0, -2.6, 1.35, 5.7, c);
      ellipse(ctx, -2.1, -5.2, 1.35, 2, 'rgba(255,255,255,0.65)', -0.4);
      ctx.strokeStyle = 'rgba(0,0,0,0.14)'; ctx.lineWidth = 0.5;
      ellipse(ctx, 0, -2.6, 4.9, 5.7); ctx.stroke();
      for (let i = 0; i < 5; i++) circle(ctx, -3.4 + i * 1.7, 2.35, 0.92, i % 2 ? '#ffd93d' : c);
      line(ctx, -2.6, 2.6, -1.8, 5.2, '#8a5a33', 0.52); line(ctx, 2.6, 2.6, 1.8, 5.2, '#8a5a33', 0.52);
      line(ctx, 0, 2.9, 0, 5.2, '#8a5a33', 0.45);
      ctx.fillStyle = '#b07a45'; roundRect(ctx, -2.1, 5.2, 4.2, 2.9, 0.5); ctx.fill();
      ctx.strokeStyle = 'rgba(122,74,40,0.7)'; ctx.lineWidth = 0.5;
      for (const yy of [6.15, 7.1]) { ctx.beginPath(); ctx.moveTo(-2.1, yy); ctx.lineTo(2.1, yy); ctx.stroke(); }
      circle(ctx, -2.55, 6.1, 0.85, '#d9a05b'); circle(ctx, 2.55, 6.1, 0.85, '#d9a05b');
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
      // BIG sitting cat, front-facing: round body, huge head, striped
      // tail curled round its paws. v0 wears cool sunglasses; v1 is
      // bundled in a bobble hat + striped scarf for next season — the
      // change reads across the whole panel at thumbnail size.
      ctx.strokeStyle = c; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-3.4, 4.6); ctx.quadraticCurveTo(-7.4, 4.2, -7.2, -0.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1.75;
      ctx.beginPath(); ctx.moveTo(-7.25, 1.6); ctx.lineTo(-6.1, 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7.1, -0.4); ctx.lineTo(-5.95, 0.05); ctx.stroke();
      ellipse(ctx, 0, 3.1, 4.3, 3.6, c); // body
      ellipse(ctx, 0, 4.1, 2.5, 2.5, 'rgba(255,247,230,0.9)'); // cream belly
      ellipse(ctx, -2.7, 6.3, 1.75, 1.05, c); ellipse(ctx, 2.7, 6.3, 1.75, 1.05, c); // paws
      line(ctx, -2.7, 5.7, -2.7, 6.7, 'rgba(0,0,0,0.25)', 0.45);
      line(ctx, 2.7, 5.7, 2.7, 6.7, 'rgba(0,0,0,0.25)', 0.45);
      poly(ctx, [[-3.5, -4.2], [-3.9, -7.6], [-1.1, -5.7]], c); // ears
      poly(ctx, [[3.5, -4.2], [3.9, -7.6], [1.1, -5.7]], c);
      poly(ctx, [[-3.15, -4.9], [-3.35, -6.8], [-1.7, -5.6]], '#ff8fab');
      poly(ctx, [[3.15, -4.9], [3.35, -6.8], [1.7, -5.6]], '#ff8fab');
      circle(ctx, 0, -2.6, 4.15, c); // huge head
      ellipse(ctx, -1.5, -4.6, 1.8, 1.05, 'rgba(255,255,255,0.4)', -0.45);
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 0.62;
      for (const sx of [-1.5, 0, 1.5]) line(ctx, sx, -6.35, sx, -5.15, 'rgba(0,0,0,0.2)', 0.62); // forehead stripes
      ellipse(ctx, 0, -0.75, 2.15, 1.55, 'rgba(255,247,230,0.95)'); // muzzle
      poly(ctx, [[-0.55, -1.55], [0.55, -1.55], [0, -0.8]], '#ff6b9d'); // nose
      ctx.beginPath(); ctx.arc(-0.62, -0.72, 0.62, 0.15, Math.PI - 0.6); ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 0.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(0.62, -0.72, 0.62, 0.6, Math.PI - 0.15); ctx.stroke();
      circle(ctx, -3.15, -1.35, 0.85, 'rgba(255,143,171,0.85)'); circle(ctx, 3.15, -1.35, 0.85, 'rgba(255,143,171,0.85)');
      ctx.strokeStyle = 'rgba(51,65,92,0.55)'; ctx.lineWidth = 0.42;
      for (const sgn of [-1, 1]) for (const wy of [-1.5, -0.85])
        line(ctx, sgn * 2.5, wy, sgn * 5.1, wy - 0.35, 'rgba(51,65,92,0.55)', 0.42); // whiskers
      if (v === 1) {
        // Bobble hat + long striped scarf, tail of scarf flying.
        ctx.beginPath(); ctx.arc(0, -4.7, 3.9, Math.PI, 0); ctx.closePath();
        ctx.fillStyle = '#118ab2'; ctx.fill();
        ctx.fillStyle = '#ffd93d'; roundRect(ctx, -4.05, -5.15, 8.1, 1.35, 0.65); ctx.fill();
        circle(ctx, 0, -8.75, 1.25, '#ffffff'); circle(ctx, -0.4, -9.1, 0.45, '#eaf6ff');
        ctx.fillStyle = '#e63946'; roundRect(ctx, -3.5, 0.35, 7, 1.75, 0.85); ctx.fill();
        ctx.fillStyle = '#ffd93d';
        for (const sx of [-2.5, -0.6, 1.3]) ctx.fillRect(sx, 0.35, 0.95, 1.75);
        ctx.fillStyle = '#e63946';
        poly(ctx, [[3.1, 1.6], [6.3, 3.1], [5.5, 5.3], [2.9, 3.6]], '#e63946');
        ctx.strokeStyle = '#e63946'; ctx.lineWidth = 0.5;
        for (const fx of [5.7, 6.15]) line(ctx, fx, 4.6, fx + 0.35, 5.9, '#e63946', 0.5);
        circle(ctx, -1.55, -3.1, 0.62, '#22304a'); circle(ctx, 1.55, -3.1, 0.62, '#22304a');
        circle(ctx, -1.75, -3.32, 0.2, '#fff'); circle(ctx, 1.35, -3.32, 0.2, '#fff');
      } else {
        // Sunglasses: too cool for this season.
        ctx.fillStyle = '#22304a';
        roundRect(ctx, -3.6, -4.05, 3.1, 2.15, 0.95); ctx.fill();
        roundRect(ctx, 0.5, -4.05, 3.1, 2.15, 0.95); ctx.fill();
        line(ctx, -0.5, -3.45, 0.5, -3.45, '#22304a', 0.7);
        line(ctx, -3.6, -3.6, -4.5, -4.1, '#22304a', 0.6); line(ctx, 3.6, -3.6, 4.5, -4.1, '#22304a', 0.6);
        line(ctx, -3, -3.75, -1.7, -2.35, 'rgba(255,255,255,0.75)', 0.62);
        line(ctx, 1.1, -3.75, 2.4, -2.35, 'rgba(255,255,255,0.75)', 0.62);
        circle(ctx, 0, 1.15, 0.85, '#ffd93d'); // collar bell
        ctx.strokeStyle = '#e63946'; ctx.lineWidth = 0.95;
        ctx.beginPath(); ctx.arc(0, 0.1, 3.15, 0.35, Math.PI - 0.35); ctx.stroke();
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

// Kinds that float: no ground shadow (they get a soft drop shadow of
// their own silhouette feel via the sky glow instead).
const FLOATING = new Set(['sun', 'cloud', 'kite', 'balloon', 'bird', 'seagull',
  'butterfly', 'bee', 'owl', 'fish']);
// Characters and hero props draw a touch larger than their authored
// radius so faces read at thumbnail size; click spots are unchanged.
const HERO_SCALE = { cat: 1.22, dog: 1.18, duck: 1.18, frog: 1.18, crab: 1.15,
  pumpkin: 1.12, snowman: 1.12, kite: 1.1, bird: 1.15, seagull: 1.15, owl: 1.15 };

// Draw a whole panel into the current transform (caller sets origin and
// scale so panel units map to pixels). Sorted by y so nearer objects
// overlap farther ones the same way in both seasons. Every grounded
// object sits in a soft contact shadow — the diorama glue that stops
// the scene looking like stickers on wallpaper — and a foreground
// fringe of tufts/drifts at the very bottom adds a third depth plane.
export function drawPanel(ctx, scene, season, side) {
  drawBackground(ctx, scene, season);
  const sorted = [...scene.objects].sort((a, b) => a.y - b.y);
  for (const obj of sorted) {
    const view = objectOnSide(obj, side);
    if (!view) continue;
    if (!FLOATING.has(view.kind)) {
      const shY = view.y + view.s * 1.32;
      ellipse(ctx, view.x + view.s * 0.14, Math.min(99, shY), view.s * 1.02, view.s * 0.24,
        season === 3 ? 'rgba(110,165,225,0.4)' : 'rgba(80,60,30,0.22)');
    }
    drawObject(ctx, view.kind, view.x, view.y,
      view.s * (HERO_SCALE[view.kind] || 1), view.c, view.v);
  }
  // Foreground fringe: out-of-focus-feel tufts / snow lumps / petals.
  const r = rng(4242 + season * 13);
  for (let i = 0; i < 17; i++) {
    const x = r() * 102 - 1, s = 1.6 + r() * 2.4;
    if (season === 3) ellipse(ctx, x, 100.6, s * 1.7, s * 0.62, 'rgba(255,255,255,0.95)');
    else if (season === 2) ellipse(ctx, x, 100.4, s * 1.5, s * 0.55, ['#e8762d', '#d94f30', '#f2a65a'][i % 3]);
    else {
      ctx.strokeStyle = season === 0 ? '#4da862' : '#2e9e63'; ctx.lineWidth = 0.85; ctx.lineCap = 'round';
      for (const dx of [-1, -0.35, 0.35, 1]) {
        ctx.beginPath(); ctx.moveTo(x + dx * s * 0.5, 101);
        ctx.quadraticCurveTo(x + dx * s * 0.8, 100 - s, x + dx * s * 1.25, 99.4 - s * 1.7); ctx.stroke();
      }
      if (i % 4 === 0) circle(ctx, x, 98.6 - s * 1.4, 0.85, ['#ff6bcb', '#ffd93d', '#ffffff'][i % 3]);
    }
  }
}
