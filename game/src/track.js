// The circuit: a closed Catmull-Rom loop through TRACK_POINTS, sampled densely so the
// cars, the AI and the renderer all share one centreline. Each sample carries its
// position, tangent, normal, distance along the loop and signed curvature, so lap
// progress, off-track checks and corner speeds are all lookups, not searches.

import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES_PER_SEGMENT } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = TRACK_POINTS;
  const count = points.length;
  const per = TRACK_SAMPLES_PER_SEGMENT;
  const samples = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let k = 0; k < per; k += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, k / per);
      samples.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, s: 0, curve: 0 });
    }
  }
  const n = samples.length;
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    a.s = length;
    length += dist;
  }
  for (let i = 0; i < n; i += 1) {
    const prev = samples[(i - 1 + n) % n];
    const next = samples[(i + 1) % n];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const sample = samples[i];
    sample.tx = dx / len;
    sample.ty = dy / len;
    sample.nx = -sample.ty;
    sample.ny = sample.tx;
  }
  // Signed curvature from how fast the tangent turns per pixel of track. This runs
  // after every tangent exists: reading a neighbour's tangent inside the loop above
  // would read a zero that has not been written yet.
  for (let i = 0; i < n; i += 1) {
    const sample = samples[i];
    const prevAngle = Math.atan2(samples[(i - 1 + n) % n].ty, samples[(i - 1 + n) % n].tx);
    const nextAngle = Math.atan2(samples[(i + 1) % n].ty, samples[(i + 1) % n].tx);
    let turn = nextAngle - prevAngle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    let ds = samples[(i + 1) % n].s - samples[(i - 1 + n) % n].s;
    if (ds <= 0) ds += length;
    sample.curve = turn / ds;
  }
  return { samples, length };
}

const built = buildSamples();

export const TRACK = {
  samples: built.samples,
  length: built.length,
  count: built.samples.length,
  halfWidth: TRACK_HALF_WIDTH,
  /** The start/finish line sits on sample 0. */
  start: built.samples[0],
};

/** Distance along the loop, wrapped to [0, length). */
export function wrapDistance(s) {
  const wrapped = s % TRACK.length;
  return wrapped < 0 ? wrapped + TRACK.length : wrapped;
}

/** The sample nearest distance `s` along the loop (interpolated between two samples). */
export function pointAt(s) {
  const wrapped = wrapDistance(s);
  const samples = TRACK.samples;
  const step = TRACK.length / TRACK.count;
  const exact = wrapped / step;
  const i0 = Math.floor(exact) % TRACK.count;
  const i1 = (i0 + 1) % TRACK.count;
  const f = exact - Math.floor(exact);
  const a = samples[i0];
  const b = samples[i1];
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    tx: a.tx + (b.tx - a.tx) * f,
    ty: a.ty + (b.ty - a.ty) * f,
    nx: a.nx + (b.nx - a.nx) * f,
    ny: a.ny + (b.ny - a.ny) * f,
    curve: a.curve + (b.curve - a.curve) * f,
    index: i0,
  };
}

/**
 * The nearest centreline sample to (x, y), searching only around `hint` (the caller's
 * last index) so a car never snaps across the loop. Returns the sample index and the
 * signed lateral offset from the centreline (positive = left of travel).
 */
export function nearestSample(x, y, hint) {
  const samples = TRACK.samples;
  const n = TRACK.count;
  const window = 30;
  let best = hint;
  let bestDist = Infinity;
  for (let d = -window; d <= window; d += 1) {
    const i = (((hint + d) % n) + n) % n;
    const sample = samples[i];
    const dx = x - sample.x;
    const dy = y - sample.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  const sample = samples[best];
  const lateral = (x - sample.x) * sample.nx + (y - sample.y) * sample.ny;
  return { index: best, lateral, distance: Math.sqrt(bestDist) };
}
