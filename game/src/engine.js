// ONE SEASON LATER — pure hunt engine. No DOM, no clock, no unseeded
// randomness: the browser UI and the headless test script drive the exact
// same rules, so a tested hunt is the shipped hunt. A round is one scene
// at one difficulty; state tracks finds, combo, score, hints, blink-compare
// charges and the clock. Clicks arrive in panel-local coordinates
// (x 0..100, y 0..100) from either panel — a difference can be tapped on
// the season it left or the season it arrived in.

import { DIFFICULTIES, SCENES, diffObjects, sceneById } from './data.js';

// Small seeded PRNG (mulberry32): endless/daily hunts are reproducible
// from their seed, and tests can pin a hunt exactly.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hashSeed = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};

// Where a difference sits in each panel: a moved object has two homes,
// a vanished one only a left home, a newcomer only a right home.
export function diffSpots(obj) {
  const d = obj.d || {};
  const spots = [];
  if (!d.show) spots.push({ side: 0, x: obj.x, y: obj.y, r: obj.s });
  if (!d.hide) spots.push({ side: 1, x: obj.x + (d.dx || 0), y: obj.y + (d.dy || 0), r: obj.s * (d.s || 1) });
  return spots;
}

// Pick which authored differences this hunt asks for. Easy takes the
// largest targets (fair first hunt), Normal the largest seven, Hard all
// ten. A seed shuffles ties and, in endless mode, which subset appears.
export function pickDifferences(scene, difficultyId, seed = 1, shuffleSubset = false) {
  const diff = DIFFICULTIES[difficultyId] || DIFFICULTIES.normal;
  const all = diffObjects(scene).map((obj, i) => ({ obj, i, size: obj.s * (obj.d.s || 1) }));
  const rng = makeRng(seed);
  if (shuffleSubset) {
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
  } else {
    all.sort((a, b) => b.size - a.size || a.i - b.i);
  }
  return all.slice(0, Math.min(diff.count, all.length)).map((e) => e.obj);
}

export function createRound({ sceneId, difficulty = 'normal', mode = 'classic', seed = 1, level = 1 }) {
  const scene = sceneById(sceneId);
  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
  const targets = pickDifferences(scene, difficulty, seed, mode === 'endless' || mode === 'daily');
  const timed = mode === 'timed';
  return {
    scene, difficulty: diff, mode, seed, level,
    targets,
    found: [],            // target objects already circled
    mistakes: 0,
    combo: 0, bestCombo: 0,
    score: 0,
    hints: diff.hints,
    blinks: diff.blinks,
    // Timed Blitz is one 90s clock across scenes; Zen has no clock at all.
    timeLeft: mode === 'zen' ? Infinity : timed ? 90 : diff.time,
    timeTotal: mode === 'zen' ? Infinity : timed ? 90 : diff.time,
    status: 'playing',    // playing | won | lost
    lastFindAt: -Infinity,
    elapsed: 0,
  };
}

export const remaining = (round) => round.targets.length - round.found.length;
export const isFound = (round, obj) => round.found.includes(obj);

// One tap. Returns a verdict the UI animates: hit (with combo/score),
// already (tapped a circled difference again — no penalty), miss.
export function applyClick(round, side, x, y) {
  if (round.status !== 'playing') return { kind: 'over' };
  let best = null, bestDist = Infinity;
  for (const obj of round.targets) {
    for (const spot of diffSpots(obj)) {
      if (spot.side !== side) continue;
      const dist = Math.hypot(x - spot.x, (y - spot.y) * 1.06);
      const reach = Math.max(spot.r, 3.2) * round.difficulty.radius + 1.6;
      if (dist <= reach && dist < bestDist) { best = obj; bestDist = dist; }
    }
  }
  if (!best) {
    round.mistakes++;
    round.combo = 0;
    if (round.mode !== 'zen') round.timeLeft = Math.max(0, round.timeLeft - 5);
    if (round.timeLeft <= 0 && round.mode !== 'zen') round.status = 'lost';
    return { kind: 'miss', mistakes: round.mistakes };
  }
  if (isFound(round, best)) return { kind: 'already', obj: best };
  // Combo: finds within 6 seconds of each other chain a multiplier.
  round.combo = round.elapsed - round.lastFindAt <= 6 ? round.combo + 1 : 1;
  round.bestCombo = Math.max(round.bestCombo, round.combo);
  round.lastFindAt = round.elapsed;
  const gained = (100 + 25 * (round.combo - 1)) * round.difficulty.scoreMul;
  round.score += gained;
  round.found.push(best);
  if (round.mode === 'timed') round.timeLeft += 6; // finds buy time in Blitz
  if (remaining(round) === 0) {
    round.status = 'won';
    if (round.mode !== 'zen' && round.mode !== 'timed')
      round.score += Math.round(round.timeLeft) * 5 * round.difficulty.scoreMul;
  }
  return { kind: 'hit', obj: best, gained, combo: round.combo, left: remaining(round) };
}

// A hint spends a charge and points at the largest unfound difference;
// the UI pulses a shrinking ring on it rather than circling it outright.
export function useHint(round) {
  if (round.status !== 'playing' || round.hints <= 0) return null;
  const open = round.targets.filter((obj) => !isFound(round, obj));
  if (!open.length) return null;
  round.hints--;
  round.combo = 0;
  round.score = Math.max(0, round.score - 50);
  return open.sort((a, b) => b.s - a.s)[0];
}

// Blink-compare: briefly flicker the right panel back to last season.
// Powerful, so charges are scarce and each use breaks the combo.
export function useBlink(round) {
  if (round.status !== 'playing' || round.blinks <= 0) return false;
  round.blinks--;
  round.combo = 0;
  return true;
}

// Advance the clock. Zen never loses; every other mode loses at zero
// unless the hunt is already won.
export function tick(round, dt) {
  if (round.status !== 'playing') return round.status;
  round.elapsed += dt;
  if (round.mode !== 'zen') {
    round.timeLeft -= dt;
    if (round.timeLeft <= 0) { round.timeLeft = 0; round.status = 'lost'; }
  }
  return round.status;
}

// Stars: a clean, quick, hint-free hunt earns three.
export function starsFor(round) {
  if (round.status !== 'won') return 0;
  let stars = 1;
  if (round.mistakes <= 2) stars++;
  if (round.mistakes === 0 && round.hints === round.difficulty.hints) stars++;
  return stars;
}

// Endless/daily scene order from a seed: same seed, same seasons.
export function seededScene(seed, level) {
  const rng = makeRng(seed + level * 7919);
  return SCENES[Math.floor(rng() * SCENES.length)];
}

export function dailySeed(dateText) {
  return hashSeed('one-season-later:' + dateText);
}

// Campaign progress is a plain object the UI persists: stars per scene,
// best score per scene, and how far the seasons have unlocked. Winning a
// scene unlocks the next; replaying can only raise stars, never lower.
export function emptyProgress() {
  return { unlocked: 1, stars: {}, best: {}, hunts: 0, finds: 0, bestCombo: 0, blitzBest: 0 };
}

export function recordWin(progress, round) {
  const idx = SCENES.indexOf(round.scene);
  const stars = starsFor(round);
  progress.stars[round.scene.id] = Math.max(progress.stars[round.scene.id] || 0, stars);
  progress.best[round.scene.id] = Math.max(progress.best[round.scene.id] || 0, round.score);
  if (idx >= 0) progress.unlocked = Math.max(progress.unlocked, Math.min(SCENES.length, idx + 2));
  progress.hunts++;
  progress.finds += round.found.length;
  progress.bestCombo = Math.max(progress.bestCombo, round.bestCombo);
  return { stars, totalStars: Object.values(progress.stars).reduce((a, b) => a + b, 0) };
}

export function recordBlitz(progress, score) {
  progress.blitzBest = Math.max(progress.blitzBest, score);
  progress.hunts++;
  return progress.blitzBest;
}

// Human label for what changed, used by the win panel's recap list so a
// finished hunt teaches the eye what the season did.
export function describeChange(obj) {
  const d = obj.d || {};
  if (d.hide) return `the ${obj.k} is gone`;
  if (d.show) return `a ${obj.k} arrived`;
  if (d.k) return `the ${obj.k} became a ${d.k}`;
  if (d.dx || d.dy) return `the ${obj.k} moved`;
  if (d.s && d.s > 1.15) return `the ${obj.k} grew`;
  if (d.s && d.s < 0.85) return `the ${obj.k} shrank`;
  if (d.c) return `the ${obj.k} changed colour`;
  return `the ${obj.k} changed`;
}

// Accuracy for the stats strip; a hunt with no taps is vacuously perfect.
export function accuracy(round) {
  const taps = round.found.length + round.mistakes;
  return taps === 0 ? 1 : round.found.length / taps;
}
