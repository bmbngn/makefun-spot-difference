// ONE SEASON LATER — game shell: screens, input, HUD, feedback.
// The twist reads in the first frame: two panels of the same place, the
// right one a season later (AUTUMN -> WINTER), three changes already
// circled in coral on BOTH panels, a big "3 / 7 found - 4 left" counter,
// and combo/hint/blink/magnifier controls along the bottom. Season sky
// and ground colours shift for free; only object changes count, and a
// pill under the panels says so, keeping the hunt fair and legible.
import { SCENES, SEASONS, SEASON_ICON, MODES, DIFFICULTIES, sceneById } from './data.js';
import {
  createRound, applyClick, useHint, useBlink, tick, remaining, isFound,
  diffSpots, starsFor, emptyProgress, recordWin, recordBlitz,
  describeChange, accuracy, seededScene, dailySeed,
} from './engine.js';
import { drawPanel, roundRect } from './art.js';
import * as sfx from './audio.js';

const W = 1280, H = 800;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const frozen = !!shot; // screenshot states never drift (timers, pulses)

const PANELS = [
  { x: 24, y: 112, w: 596, h: 548 },
  { x: 660, y: 112, w: 596, h: 548 },
];
const INK = '#33415c', CORAL = '#ff4d6d', TEAL = '#06a896', GOLD = '#ffb703';

let progress = emptyProgress();
try {
  const saved = JSON.parse(localStorage.getItem('one-season-later-v1') || 'null');
  if (saved && typeof saved === 'object') progress = { ...emptyProgress(), ...saved };
} catch { /* private mode: play without saving */ }
const save = () => { try { localStorage.setItem('one-season-later-v1', JSON.stringify(progress)); } catch { /* ignore */ } };

const app = {
  screen: 'menu',           // menu | play
  mode: 'campaign',
  difficulty: 'normal',
  round: null,
  buttons: [],
  mouse: { x: -99, y: -99 },
  magnifier: false,
  hintObj: null, hintUntil: 0,
  blinkUntil: 0,
  wrong: null,              // {side,x,y,until}
  pops: [],                 // floating score text
  particles: [],
  ringAt: new Map(),        // obj -> find time, for the pop-in ring
  banner: '',
  blitzScore: 0,
  seed: 20261215,
  level: 1,
  lastTs: 0,
  recorded: false,
};

const now = () => (frozen ? 10000 : performance.now());
const fmtTime = (t) => (!isFinite(t) ? '∞' : `${Math.floor(t / 60)}:${String(Math.max(0, Math.ceil(t % 60))).padStart(2, '0')}`);

function announce(text) { if (statusEl) statusEl.textContent = text; }

function startRound(sceneId, opts = {}) {
  const seed = opts.seed ?? app.seed;
  app.round = createRound({
    sceneId, difficulty: app.difficulty, mode: app.mode, seed, level: app.level,
  });
  if (opts.carryTime != null) app.round.timeLeft = opts.carryTime;
  if (opts.carryScore != null) app.round.score = opts.carryScore;
  app.screen = 'play';
  app.hintObj = null; app.wrong = null; app.pops = []; app.particles = [];
  app.ringAt = new Map(); app.recorded = false;
  app.banner = `${app.round.scene.name}: ${SEASONS[app.round.scene.season]} → ${SEASONS[(app.round.scene.season + 1) % 4]}`;
  announce(`${app.banner}. Find ${app.round.targets.length} changes.`);
}

function startMode(mode) {
  app.mode = mode;
  app.level = 1;
  app.blitzScore = 0;
  if (mode === 'daily') {
    const d = new Date();
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    app.seed = dailySeed(key);
    startRound(seededScene(app.seed, 1).id, { seed: app.seed });
  } else if (mode === 'endless') {
    app.seed = 987654;
    startRound(seededScene(app.seed, 1).id, { seed: app.seed + 1 });
  } else if (mode === 'timed') {
    startRound(SCENES[0].id);
  } else {
    app.screen = 'menu';
  }
}

function onRoundEnd() {
  const r = app.round;
  if (app.recorded) return;
  app.recorded = true;
  if (r.status === 'won') {
    sfx.playWin();
    if (app.mode === 'campaign' || app.mode === 'classic') { recordWin(progress, r); save(); }
    if (app.mode === 'timed') { /* next scene continues the clock */ }
  } else {
    sfx.playLose();
    if (app.mode === 'timed') { recordBlitz(progress, r.score); save(); }
  }
}

function nextAfterWin() {
  const r = app.round;
  if (app.mode === 'timed') {
    app.level++;
    const scene = SCENES[(SCENES.indexOf(r.scene) + 1) % SCENES.length];
    startRound(scene.id, { carryTime: r.timeLeft, carryScore: r.score });
  } else if (app.mode === 'endless') {
    app.level++;
    app.difficulty = app.level % 3 === 1 ? 'easy' : app.level % 3 === 2 ? 'normal' : 'hard';
    startRound(seededScene(app.seed, app.level).id, { seed: app.seed + app.level });
  } else {
    const idx = SCENES.indexOf(r.scene);
    if (idx + 1 < SCENES.length) startRound(SCENES[idx + 1].id);
    else app.screen = 'menu';
  }
}

// ---- drawing helpers ---------------------------------------------------
function text(str, x, y, size, color = INK, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function pill(x, y, w, h, fill, label, size = 19, color = '#ffffff') {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = fill; ctx.fill();
  text(label, x + w / 2, y + h / 2 + 1, size, color, 'center');
}

function button(x, y, w, h, label, action, fill = '#ffffff', color = INK, size = 19) {
  const hover = app.mouse.x >= x && app.mouse.x <= x + w && app.mouse.y >= y && app.mouse.y <= y + h;
  ctx.save();
  ctx.shadowColor = 'rgba(51,65,92,0.22)'; ctx.shadowBlur = hover ? 14 : 8; ctx.shadowOffsetY = 3;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = hover ? '#fff3d6' : fill; ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(51,65,92,0.18)'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 16); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, size, color, 'center');
  app.buttons.push({ x, y, w, h, action });
}

// Panels are static art (only rings/HUD animate), so each rendered
// panel is cached offscreen keyed by scene/season/side/size. The menu
// draws 24 mini panels and play redraws two big ones every frame;
// without the cache the detailed diorama art would repaint constantly.
const panelCache = new Map();
function cachedPanel(rect, scene, season, side) {
  const key = `${scene.id}|${season}|${side}|${rect.w}x${rect.h}`;
  let c = panelCache.get(key);
  if (c) return c;
  if (panelCache.size > 40) panelCache.clear();
  c = document.createElement('canvas');
  c.width = rect.w; c.height = rect.h;
  const g = c.getContext('2d');
  g.scale(rect.w / 100, rect.h / 100);
  drawPanel(g, scene, season, side);
  // Gentle top-light vignette so the diorama feels lit, not flat.
  const vg = g.createLinearGradient(0, 0, 0, 100);
  vg.addColorStop(0, 'rgba(255,255,255,0.10)'); vg.addColorStop(0.7, 'rgba(255,255,255,0)');
  vg.addColorStop(1, 'rgba(51,65,92,0.08)');
  g.fillStyle = vg; g.fillRect(0, 0, 100, 100);
  panelCache.set(key, c);
  return c;
}

function drawPanelAt(rect, scene, season, side) {
  ctx.save();
  ctx.shadowColor = 'rgba(51,65,92,0.32)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 9;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 24);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 24);
  ctx.clip();
  ctx.drawImage(cachedPanel(rect, scene, season, side), rect.x, rect.y);
  ctx.restore();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 24); ctx.stroke();
  ctx.strokeStyle = 'rgba(51,65,92,0.22)'; ctx.lineWidth = 2;
  roundRect(ctx, rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, 28); ctx.stroke();
}

const toPanel = (rect, lx, ly) => ({ x: rect.x + (lx / 100) * rect.w, y: rect.y + (ly / 100) * rect.h });

// A four-point sparkle star, the game's "found it!" punctuation.
function sparkle(x, y, r, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
  ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
  ctx.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
  ctx.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}

// The found ring: thick coral double ring with a white keyline, a burst
// of gold sparkles riding the circumference, and a fat teal check badge.
// It must shout "ketemu!" from across the room / at thumbnail size.
function drawRing(rect, spot, color, width, scale = 1, check = false) {
  const p = toPanel(rect, spot.x, spot.y);
  const r = Math.max(28, (spot.r / 100) * rect.w * 1.28) * scale;
  if (check) { // soft halo behind the ring
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 9, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,77,109,0.28)'; ctx.lineWidth = 13; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = color; ctx.lineWidth = width + 2.5; ctx.stroke();
  if (check) {
    const cols = ['#ffb703', '#ffd93d', '#ff8fab', '#ffb703', '#06d6a0', '#ffd93d', '#ff8fab', '#ffb703'];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      sparkle(p.x + Math.cos(a) * (r + 13), p.y + Math.sin(a) * (r + 13),
        i % 2 ? 9 : 13, cols[i], a);
    }
    const bx = p.x + r * 0.74, by = p.y - r * 0.74;
    ctx.save();
    ctx.shadowColor = 'rgba(51,65,92,0.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    ctx.beginPath(); ctx.arc(bx, by, 19, 0, Math.PI * 2);
    ctx.fillStyle = TEAL; ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 8.5, by + 0.5); ctx.lineTo(bx - 2.5, by + 7); ctx.lineTo(bx + 9.5, by - 7.5);
    ctx.stroke();
  }
}

// ---- play screen -------------------------------------------------------
function drawPlay() {
  const r = app.round;
  const scene = r.scene;
  const seasonA = scene.season, seasonB = (scene.season + 1) % 4;
  const blinking = now() < app.blinkUntil;

  // Header: name + twist on the left, score/combo on the right.
  ctx.save();
  ctx.shadowColor = 'rgba(255,159,67,0.55)'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 3;
  text('🍂 ONE SEASON LATER ❄', 26, 34, 40, INK);
  ctx.restore();
  text(`${scene.name} — same place, one season later. Spot what changed!`, 28, 74, 20.5, '#5d6f88', 'left', 700);
  ctx.save();
  ctx.shadowColor = 'rgba(255,183,3,0.65)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3;
  pill(868, 12, 186, 48, GOLD, `★ ${r.score}`, 25, '#5b3a00');
  ctx.restore();
  if (r.combo >= 2) { // combo pill glows and throws sparkles when lit
    ctx.save();
    ctx.shadowColor = 'rgba(255,77,109,0.8)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 3;
    pill(1066, 12, 190, 48, CORAL, `🔥 COMBO ×${r.combo}`, 23);
    ctx.restore();
    sparkle(1062, 12, 12, '#ffb703', 0.4); sparkle(1258, 58, 10, '#ffd93d', 0.9);
    sparkle(1256, 8, 8, '#ff8fab', 0.2);
  } else {
    pill(1066, 12, 190, 48, '#c9d6e3', 'combo —', 21);
  }
  text(`${MODES.find((m) => m.id === r.mode).label} · ${r.difficulty.label}` +
    (r.mode === 'endless' || r.mode === 'timed' ? ` · level ${app.level}` : ''),
    1254, 82, 18, '#6b7a90', 'right', 700);

  // Panels.
  drawPanelAt(PANELS[0], scene, seasonA, 0);
  drawPanelAt(PANELS[1], scene, blinking ? seasonA : seasonB, blinking ? 0 : 1);
  pill(PANELS[0].x + 16, PANELS[0].y + 14, 196, 42, 'rgba(51,65,92,0.88)',
    `${SEASON_ICON[seasonA]} ${SEASONS[seasonA].toUpperCase()}`, 21);
  pill(PANELS[1].x + PANELS[1].w - 276, PANELS[1].y + 14, 260, 42,
    blinking ? CORAL : 'rgba(51,65,92,0.88)',
    blinking ? '👁 BLINK!' : `${SEASON_ICON[seasonB]} ${SEASONS[seasonB].toUpperCase()} · +1 season`, 20);

  // Centre arrow badge: the whole twist in one glyph.
  ctx.save();
  ctx.shadowColor = 'rgba(51,65,92,0.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  ctx.beginPath(); ctx.arc(640, 386, 37, 0, Math.PI * 2);
  ctx.fillStyle = CORAL; ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(640, 386, 37, 0, Math.PI * 2); ctx.stroke();
  text('➜', 640, 388, 38, '#ffffff', 'center');

  // Found rings on both panels, popping in.
  for (const obj of r.found) {
    const age = frozen ? 999 : now() - (app.ringAt.get(obj) || 0);
    const scale = age < 260 ? 1.45 - 0.45 * (age / 260) : 1;
    for (const spot of diffSpots(obj)) drawRing(PANELS[spot.side], spot, CORAL, 6, scale, true);
  }
  // Hint pulse: shrinking rings, never a free circle.
  if (app.hintObj && now() < app.hintUntil && !isFound(r, app.hintObj)) {
    const phase = frozen ? 0.45 : ((now() % 900) / 900);
    for (const spot of diffSpots(app.hintObj)) {
      drawRing(PANELS[spot.side], spot, GOLD, 6, 2.1 - phase * 1.1, false);
      const p = toPanel(PANELS[spot.side], spot.x, spot.y);
      text('💡', p.x, p.y - Math.max(34, spot.r * 7), 30, INK, 'center');
    }
  }
  // Wrong tap X.
  if (app.wrong && now() < app.wrong.until) {
    const p = toPanel(PANELS[app.wrong.side], app.wrong.x, app.wrong.y);
    ctx.strokeStyle = '#e63946'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - 16, p.y - 16); ctx.lineTo(p.x + 16, p.y + 16);
    ctx.moveTo(p.x + 16, p.y - 16); ctx.lineTo(p.x - 16, p.y + 16);
    ctx.stroke();
  }
  // Confetti + sparkle particles, then floating score popups on a
  // white pill so "+300" reads over any scene colour.
  for (const pt of app.particles) {
    ctx.globalAlpha = Math.max(0, 1 - pt.age / 850);
    if (pt.shape === 'star') sparkle(pt.x, pt.y, pt.r * 2.1, pt.color, pt.age * 0.006);
    else if (pt.shape === 'rect') {
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.age * 0.01 + pt.r);
      ctx.fillStyle = pt.color; ctx.fillRect(-pt.r, -pt.r * 0.45, pt.r * 2, pt.r * 0.9);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fillStyle = pt.color; ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const pop of app.pops) {
    const a = Math.max(0, 1 - pop.age / 1250);
    const rise = pop.age * 0.05;
    const popScale = pop.age < 160 ? 0.6 + 0.4 * (pop.age / 160) : 1;
    ctx.globalAlpha = a;
    ctx.font = `900 ${Math.round(34 * popScale)}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
    const w = ctx.measureText(pop.label).width + 34;
    ctx.save();
    ctx.shadowColor = 'rgba(51,65,92,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    roundRect(ctx, pop.x - w / 2, pop.y - rise - 24, w, 48, 24);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.restore();
    ctx.strokeStyle = pop.color; ctx.lineWidth = 3.5;
    roundRect(ctx, pop.x - w / 2, pop.y - rise - 24, w, 48, 24); ctx.stroke();
    text(pop.label, pop.x, pop.y - rise + 1, Math.round(34 * popScale), pop.color, 'center', 900);
    sparkle(pop.x - w / 2 - 6, pop.y - rise - 22, 11, '#ffb703', 0.5);
    sparkle(pop.x + w / 2 + 6, pop.y - rise + 20, 9, '#ff8fab', 1);
  }
  ctx.globalAlpha = 1;

  // Magnifier lens follows the mouse over either panel.
  if (app.magnifier && r.status === 'playing') {
    const side = PANELS.findIndex((p) => app.mouse.x >= p.x && app.mouse.x <= p.x + p.w &&
      app.mouse.y >= p.y && app.mouse.y <= p.y + p.h);
    if (side >= 0) {
      const rect = PANELS[side];
      const lx = ((app.mouse.x - rect.x) / rect.w) * 100;
      const ly = ((app.mouse.y - rect.y) / rect.h) * 100;
      ctx.save();
      ctx.beginPath(); ctx.arc(app.mouse.x, app.mouse.y, 118, 0, Math.PI * 2); ctx.clip();
      const zoom = (rect.w / 100) * 2.1;
      ctx.translate(app.mouse.x - lx * zoom, app.mouse.y - ly * zoom);
      ctx.scale(zoom, zoom * (rect.h / rect.w));
      drawPanel(ctx, scene, side === 0 ? seasonA : seasonB, side);
      ctx.restore();
      ctx.beginPath(); ctx.arc(app.mouse.x, app.mouse.y, 118, 0, Math.PI * 2);
      ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
      line2(app.mouse.x + 84, app.mouse.y + 84, app.mouse.x + 138, app.mouse.y + 138, INK, 15);
      pill(app.mouse.x - 62, app.mouse.y - 158, 124, 36, INK, '🔍 ×2.1', 19);
    }
  }

  // Bottom bar: counter, timer, tools.
  const left = remaining(r);
  ctx.save();
  ctx.shadowColor = 'rgba(51,65,92,0.25)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  roundRect(ctx, 24, 678, 1232, 98, 22);
  ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(51,65,92,0.16)'; ctx.lineWidth = 2;
  roundRect(ctx, 24, 678, 1232, 98, 22); ctx.stroke();
  text(`Found ${r.found.length} / ${r.targets.length}`, 48, 710, 40, INK, 'left', 900);
  ctx.save();
  if (left) { ctx.shadowColor = 'rgba(255,77,109,0.55)'; ctx.shadowBlur = 12; }
  pill(48, 738, 210, 34, left ? CORAL : TEAL, left ? `🔎 ${left} still hiding` : '🎉 all found!', 19);
  ctx.restore();
  // Progress dots: fat teal checks for found, hollow for hiding.
  r.targets.forEach((obj, i) => {
    const dx = 334 + i * 33;
    ctx.beginPath(); ctx.arc(dx, 710, 15.5, 0, Math.PI * 2);
    ctx.fillStyle = isFound(r, obj) ? TEAL : '#e3ebf2'; ctx.fill();
    ctx.strokeStyle = isFound(r, obj) ? TEAL : '#a9bfd4'; ctx.lineWidth = 3; ctx.stroke();
    if (isFound(r, obj)) text('✓', dx, 711, 19, '#ffffff', 'center', 900);
    else text('?', dx, 711, 17, '#93a5ba', 'center', 900);
  });
  text('season colours don’t count', 320, 750, 17, '#6b7a90', 'left', 700);
  // Timer.
  const urgent = isFinite(r.timeLeft) && r.timeLeft < 20 && r.status === 'playing';
  text(`⏱ ${fmtTime(r.timeLeft)}`, 700, 712, 32, urgent ? '#e63946' : INK, 'center');
  roundRect(ctx, 612, 738, 176, 16, 8); ctx.fillStyle = '#e3ebf2'; ctx.fill();
  if (isFinite(r.timeLeft)) {
    const frac = Math.max(0, Math.min(1, r.timeLeft / r.timeTotal));
    roundRect(ctx, 612, 738, 176 * frac, 16, 8);
    ctx.fillStyle = urgent ? '#e63946' : TEAL; ctx.fill();
  }
  button(812, 696, 132, 62, `💡 Hint ${r.hints}`, () => doHint(), r.hints ? '#fff3d6' : '#eef2f6');
  button(956, 696, 132, 62, `👁 Blink ${r.blinks}`, () => doBlink(), r.blinks ? '#ffe8f3' : '#eef2f6');
  button(1100, 696, 72, 62, '🔍', () => { app.magnifier = !app.magnifier; sfx.playClick(); },
    app.magnifier ? '#d8f7ee' : '#ffffff');
  button(1182, 696, 62, 62, '☰', () => { app.screen = 'menu'; sfx.playClick(); });

  if (r.status !== 'playing') drawEndCard();
}

function line2(x1, y1, x2, y2, color, w) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke();
}

function drawEndCard() {
  const r = app.round;
  const won = r.status === 'won';
  ctx.fillStyle = 'rgba(51,65,92,0.34)';
  ctx.fillRect(0, 0, W, H);
  const x = 390, y = 196, w = 500, h = 408;
  ctx.save();
  ctx.shadowColor = 'rgba(51,65,92,0.4)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
  roundRect(ctx, x, y, w, h, 28); ctx.fillStyle = '#fffaf0'; ctx.fill();
  ctx.restore();
  text(won ? '🎉 Season spotted!' : '🍂 The season turned…', 640, y + 52, 38, INK, 'center');
  if (won) {
    const stars = starsFor(r);
    text('★'.repeat(stars) + '☆'.repeat(3 - stars), 640, y + 104, 46, GOLD, 'center');
  } else {
    text(`${remaining(r)} change${remaining(r) === 1 ? '' : 's'} still hiding`, 640, y + 104, 24, '#6b7a90', 'center', 700);
  }
  text(`Score ${r.score} · best combo ×${r.bestCombo} · accuracy ${Math.round(accuracy(r) * 100)}%`,
    640, y + 148, 21, INK, 'center', 700);
  // Recap: what the season actually did (first four changes).
  r.targets.slice(0, 4).forEach((obj, i) => {
    text(`${isFound(r, obj) ? '✓' : '·'} ${describeChange(obj)}`, 640, y + 192 + i * 32, 20,
      isFound(r, obj) ? TEAL : '#93a5ba', 'center', 700);
  });
  const more = r.targets.length - 4;
  if (more > 0) text(`…and ${more} more`, 640, y + 192 + 4 * 32, 18, '#93a5ba', 'center', 700);
  if (won) button(x + 40, y + h - 84, 200, 58, app.mode === 'timed' ? 'Next scene ➜' : 'Next season ➜',
    () => { sfx.playClick(); nextAfterWin(); }, TEAL, '#ffffff', 21);
  else button(x + 40, y + h - 84, 200, 58, 'Try again', () => {
    sfx.playClick();
    if (app.mode === 'timed') startMode('timed'); else startRound(r.scene.id);
  }, CORAL, '#ffffff', 21);
  button(x + 260, y + h - 84, 200, 58, '☰ Map & modes', () => { app.screen = 'menu'; sfx.playClick(); });
}

// ---- menu / map screen -------------------------------------------------
function drawMenu() {
  ctx.save();
  ctx.shadowColor = 'rgba(255,159,67,0.6)'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 4;
  text('🍂 ONE SEASON LATER ❄', 640, 48, 56, INK, 'center', 900);
  ctx.restore();
  sparkle(268, 30, 13, '#ffb703', 0.4); sparkle(1014, 66, 11, '#ff8fab', 0.9);
  text('Spot what changed when the season turned — the right picture is the same place, one season later.',
    640, 94, 21.5, '#5d6f88', 'center', 700);

  // Mode pills.
  MODES.forEach((m, i) => {
    const x = 66 + i * 196;
    button(x, 116, 184, 58, `${m.icon} ${m.label}`, () => { sfx.playClick(); startMode(m.id); },
      app.mode === m.id ? '#ffe3ec' : '#ffffff', INK, 19);
  });
  text(MODES.find((m) => m.id === app.mode).blurb, 640, 196, 19, '#6b7a90', 'center', 700);

  // Difficulty pills.
  Object.values(DIFFICULTIES).forEach((d, i) => {
    const x = 416 + i * 156;
    button(x, 216, 144, 46, `${d.label} · ${d.count}`, () => { app.difficulty = d.id; sfx.playClick(); },
      app.difficulty === d.id ? '#d8f7ee' : '#ffffff', INK, 19);
  });

  // Scene cards: real mini renders of each place in its first season.
  SCENES.forEach((scene, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 40 + col * 306, y = 282 + row * 142, w = 290, h = 130;
    const locked = app.mode === 'campaign' && i >= progress.unlocked;
    ctx.save();
    ctx.shadowColor = 'rgba(51,65,92,0.20)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
    roundRect(ctx, x, y, w, h, 18); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.restore();
    drawPanelAt({ x: x + 8, y: y + 8, w: 150, h: 92 }, scene, scene.season, 0);
    drawPanelAt({ x: x + 166, y: y + 8, w: 116, h: 92 }, scene, (scene.season + 1) % 4, 1);
    text(scene.name, x + 12, y + 114, 16.5, INK);
    const stars = progress.stars[scene.id] || 0;
    text(locked ? '🔒 locked' : `${SEASON_ICON[scene.season]}→${SEASON_ICON[(scene.season + 1) % 4]} ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`,
      x + w - 10, y + 114, 15.5, locked ? '#93a5ba' : GOLD, 'right');
    if (!locked) app.buttons.push({
      x, y, w, h,
      action: () => {
        sfx.playClick();
        if (app.mode === 'timed' || app.mode === 'endless' || app.mode === 'daily') startMode(app.mode);
        else startRound(scene.id);
      },
    });
  });

  const totalStars = Object.values(progress.stars).reduce((a, b) => a + b, 0);
  text(`★ ${totalStars}/36 · hunts ${progress.hunts} · finds ${progress.finds} · best combo ×${progress.bestCombo} · blitz best ${progress.blitzBest}`,
    640, 730, 20, INK, 'center', 700);
  text('Click a change in either panel · H hint · B blink-compare · M magnifier · Esc map · season colours never count',
    640, 762, 18, '#6b7a90', 'center', 700);
  button(1152, 18, 104, 48, sfx.isMuted() ? '🔇' : '🔊', () => sfx.setMuted(!sfx.isMuted()));
}

// ---- actions -----------------------------------------------------------
function burst(x, y) {
  const colors = [CORAL, GOLD, TEAL, '#7c5cff', '#ff8fab', '#4dc9ff'];
  const shapes = ['star', 'rect', 'dot'];
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + (i % 3) * 0.14;
    const speed = 70 + (i % 6) * 30;
    app.particles.push({
      x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 55,
      r: 3.4 + (i % 4) * 1.1, color: colors[i % colors.length],
      shape: shapes[i % 3], age: 0,
    });
  }
}

function doHint() {
  const obj = useHint(app.round);
  if (obj) { app.hintObj = obj; app.hintUntil = now() + 2600; sfx.playHint(); announce('Hint: look inside the gold rings.'); }
}

function doBlink() {
  if (useBlink(app.round)) { app.blinkUntil = now() + 1400; sfx.playBlink(); }
}

function panelClick(side, lx, ly, px, py) {
  const r = app.round;
  const verdict = applyClick(r, side, lx, ly);
  if (verdict.kind === 'hit') {
    app.ringAt.set(verdict.obj, now());
    burst(px, py);
    app.pops.push({ x: px, y: py - 34, label: `+${verdict.gained}${verdict.combo > 1 ? ` ×${verdict.combo}` : ''}`, color: CORAL, age: 0 });
    if (app.hintObj === verdict.obj) app.hintObj = null;
    sfx.playFind(verdict.combo);
    announce(`Found one. ${verdict.left} left.`);
    if (r.status === 'won') onRoundEnd();
  } else if (verdict.kind === 'miss') {
    app.wrong = { side, x: lx, y: ly, until: now() + 650 };
    app.pops.push({ x: px, y: py - 30, label: r.mode === 'zen' ? 'not that one' : '−5s', color: '#e63946', age: 0 });
    sfx.playMiss();
    if (r.status === 'lost') onRoundEnd();
  }
}

// ---- input -------------------------------------------------------------
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

canvas.addEventListener('pointermove', (e) => { app.mouse = canvasPos(e); });
canvas.addEventListener('pointerdown', (e) => {
  const p = canvasPos(e);
  app.mouse = p;
  for (const b of [...app.buttons].reverse()) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  }
  if (app.screen !== 'play' || !app.round || app.round.status !== 'playing') return;
  const side = PANELS.findIndex((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  if (side < 0) return;
  const rect = PANELS[side];
  panelClick(side, ((p.x - rect.x) / rect.w) * 100, ((p.y - rect.y) / rect.h) * 100, p.x, p.y);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') app.screen = 'menu';
  if (app.screen !== 'play' || !app.round) return;
  if (e.key === 'h' || e.key === 'H') doHint();
  if (e.key === 'b' || e.key === 'B') doBlink();
  if (e.key === 'm' || e.key === 'M') app.magnifier = !app.magnifier;
});

// ---- screenshot staging: real frozen states of the shipped game --------
// cover    meadow Autumn->Winter, 3 circled, 4 hiding, combo lit
// blitz    harbor Timed, 4 circled, clock low, magnifier lens open
// map      campaign map: 12 places, modes, difficulties, stars
// festival balloon finale on Hard, hint rings pulsing on a hiding change
function stageShot(name) {
  if (name === 'map') {
    app.mode = 'campaign'; app.difficulty = 'normal';
    progress = { ...emptyProgress(), unlocked: 9, hunts: 14, finds: 86, bestCombo: 6, blitzBest: 2450,
      stars: { meadow: 3, harbor: 3, orchard: 2, pond: 3, market: 2, beach: 2, camp: 1, bakery: 2 } };
    app.screen = 'menu';
    return;
  }
  if (name === 'blitz') {
    app.mode = 'timed'; app.difficulty = 'hard'; app.level = 3;
    startRound('harbor');
    stageFinds(4); app.round.timeLeft = 37; app.round.combo = 4;
    app.magnifier = true; app.mouse = { x: 905, y: 565 };
    return;
  }
  if (name === 'festival') {
    app.mode = 'classic'; app.difficulty = 'hard';
    startRound('festival');
    stageFinds(3);
    app.hintObj = [...app.round.targets].reverse().find((o) => o.k === 'tree' && !isFound(app.round, o)) ||
      app.round.targets.find((o) => !isFound(app.round, o));
    app.hintUntil = now() + 99999;
    app.round.timeLeft = 96;
    return;
  }
  // cover (default): circle the three most legible changes — giant
  // pumpkin become giant snowman, orange tree gone bare under snow,
  // kite flown across the sky — mid-celebration: confetti still in the
  // air around the snowman ring and a fat "+300 ×3" popup above it.
  // The four still hiding (snowy house roof, second bare tree, cat in
  // scarf+hat, new sled) are all big enough to spot while scanning.
  app.mode = 'campaign'; app.difficulty = 'normal';
  startRound('meadow');
  stageFinds(3, ['pumpkin', 'tree', 'kite']);
  app.round.combo = 3;
  app.round.timeLeft = 128;
  stageCelebration(1, 21, 77, '+300 ×3');
  stageCelebration(0, 32, 19, null); // smaller confetti at the kite ring
}

// Freeze a find-celebration at its prettiest instant for screenshots:
// burst particles pre-advanced along their arcs, popup already popped.
function stageCelebration(side, lx, ly, label) {
  const p = toPanel(PANELS[side], lx, ly);
  const before = app.particles.length;
  burst(p.x, p.y);
  for (const pt of app.particles.slice(before)) {
    pt.age = label ? 320 : 380;
    pt.x += pt.vx * (pt.age / 1000);
    pt.y += pt.vy * (pt.age / 1000) + 130 * (pt.age / 1000) ** 2;
    pt.r *= label ? 0.85 : 0.75; // confetti frames the find, never covers it
  }
  if (label) app.pops.push({ x: p.x + 34, y: p.y - 104, label, color: CORAL, age: 190 });
}

function stageFinds(n, preferKinds = []) {
  const r = app.round;
  // Prefer named legible changes, then the largest remaining targets.
  const preferred = preferKinds
    .map((k) => r.targets.find((o) => o.k === k))
    .filter(Boolean);
  const rest = [...r.targets].filter((o) => !preferred.includes(o)).sort((a, b) => b.s - a.s);
  const order = [...preferred, ...rest];
  for (const obj of order.slice(0, n)) {
    r.found.push(obj);
    app.ringAt.set(obj, 0);
  }
  r.score = n * 250 * r.difficulty.scoreMul / 2;
  r.bestCombo = Math.max(r.bestCombo, n);
}

// ---- main loop ---------------------------------------------------------
function frame(ts) {
  const dt = Math.min(0.05, app.lastTs ? (ts - app.lastTs) / 1000 : 0);
  app.lastTs = ts;
  if (!frozen && app.screen === 'play' && app.round && app.round.status === 'playing') {
    const before = app.round.status;
    tick(app.round, dt);
    if (before === 'playing' && app.round.status === 'lost') onRoundEnd();
  }
  if (!frozen) {
    for (const pt of app.particles) {
      pt.age += dt * 1000; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 260 * dt;
    }
    app.particles = app.particles.filter((pt) => pt.age < 850);
    for (const pop of app.pops) pop.age += dt * 1000;
    app.pops = app.pops.filter((pop) => pop.age < 1250);
  }

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#fff3d9'); bg.addColorStop(0.5, '#ffe9f4'); bg.addColorStop(1, '#dff4ff');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // Faint confetti-dot wallpaper behind the panels (deterministic grid).
  const dotCols = ['rgba(255,77,109,0.16)', 'rgba(255,183,3,0.2)', 'rgba(6,168,150,0.16)', 'rgba(77,201,255,0.2)'];
  for (let i = 0; i < 90; i++) {
    const dx = ((i * 137) % 1260) + 10, dy = ((i * 89) % 780) + 10;
    ctx.beginPath(); ctx.arc(dx, dy, 3 + (i % 3), 0, Math.PI * 2);
    ctx.fillStyle = dotCols[i % 4]; ctx.fill();
  }
  app.buttons = [];
  if (app.screen === 'menu') drawMenu(); else drawPlay();
  requestAnimationFrame(frame);
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = W; canvas.height = H;
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();
if (shot) stageShot(shot);
requestAnimationFrame(frame);
