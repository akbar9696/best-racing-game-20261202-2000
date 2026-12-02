// One racing car: arcade physics in world space, plus the rival AI that drives the
// same physics. A car has a heading and a velocity vector; steering turns the heading,
// the engine pushes along it, and grip kills sideways slide — less grip on grass, and
// much less while drifting hard, which is when the tyres leave marks.

import { PLAYER, TRACK_HALF_WIDTH } from './config.js';
import { TRACK, nearestSample, pointAt, wrapDistance } from './track.js';

export const EVENT_SCRAPE = 1;
export const EVENT_DRIFT = 2;
export const EVENT_LAP = 4;
export const EVENT_FINISH = 8;

const CAR_LENGTH = 30;
const CAR_WIDTH = 16;
const COLLIDE_RADIUS = 17;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createCar(def, startIndex, lateral, heading) {
  const spot = TRACK.samples[startIndex];
  return {
    name: def.name,
    color: def.color,
    skill: def.skill ?? 1,
    x: spot.x + spot.nx * lateral,
    y: spot.y + spot.ny * lateral,
    angle: heading,
    vx: 0,
    vy: 0,
    seg: startIndex,
    lateral,
    lap: 0,
    progress: 0,
    finished: false,
    finishMs: 0,
    drifting: false,
    scraping: false,
    // The AI's lane: a fixed offset from the centreline, swaying with the corners.
    lane: lateral,
    lookTime: 0.4 + (1 - (def.skill ?? 1)) * 0.25,
  };
}

/** Total race distance covered, for ranking: laps first, then distance along the loop. */
export function raceDistance(car) {
  return car.lap * TRACK.length + car.progress;
}

/**
 * One fixed step of arcade physics. `drive` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * Returns event flags (scrape / drift / lap / finish) for the caller to react to.
 */
export function stepCar(car, drive, dt, lapTarget) {
  let events = 0;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  let forward = car.vx * fx + car.vy * fy;
  let sideways = car.vx * rx + car.vy * ry;

  const onAsphalt = Math.abs(car.lateral) <= TRACK_HALF_WIDTH;
  const topSpeed = PLAYER.topSpeed * car.skill * (onAsphalt ? 1 : 0.55);
  const accel = PLAYER.accel * car.skill * (onAsphalt ? 1 : 0.45);

  if (drive.throttle > 0) forward += accel * drive.throttle * dt;
  if (drive.brake > 0) {
    if (forward > 5) forward -= PLAYER.brake * drive.brake * dt;
    else forward -= accel * 0.55 * drive.brake * dt; // reversing
  }
  // Drag and rolling resistance, then the speed caps.
  forward -= forward * 0.22 * dt;
  forward = clamp(forward, -PLAYER.reverseTop, topSpeed);

  // Steering bites harder as speed builds, then eases off at the very top end. A
  // small floor keeps the wheels turning at a crawl, so a car pinned on the wall can
  // steer itself back onto the road instead of sitting there forever. Scraping the
  // wall steadies the car: the wall drags it straight instead of letting it spin.
  // The clamp parks a car exactly on the limit, so test a little inside it — a
  // strict > on the limit itself flickers with floating-point rounding.
  const scrapingWall = Math.abs(car.lateral) > TRACK_HALF_WIDTH + 8;
  const speedFactor = Math.max(0.15, clamp(Math.abs(forward) / 130, 0, 1)) * (1 - clamp((Math.abs(forward) - 430) / 600, 0, 0.3)) * (scrapingWall ? 0.35 : 1);
  // Steering reverses only when the car is genuinely rolling backwards. A dead
  // zone around zero keeps wall shoves and spring pushes — which flicker `forward`
  // a few px/s either way — from flipping the steering every step and cancelling
  // the turn out entirely.
  car.angle += drive.steer * PLAYER.turnRate * speedFactor * dt * (forward < -30 ? -1 : 1);

  // Drift: hard steering at speed breaks the rear loose, grip falls away.
  car.drifting = onAsphalt && Math.abs(drive.steer) > 0.72 && Math.abs(forward) > 270 && Math.abs(sideways) > 55;
  const grip = !onAsphalt ? 3.4 : car.drifting ? 2.3 : 10.5;
  sideways *= Math.exp(-grip * dt);
  if (car.drifting) events |= EVENT_DRIFT;

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = forward * nfx + sideways * nrx;
  car.vy = forward * nfy + sideways * nry;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where the car is on the loop, and whether it has left the asphalt.
  const near = nearestSample(car.x, car.y, car.seg);
  const prevSeg = car.seg;
  car.seg = near.index;
  car.lateral = near.lateral;
  car.progress = TRACK.samples[car.seg].s;
  // Crossing the start line forward: the sample index wraps from the end to the start.
  if (prevSeg > TRACK.count - 60 && car.seg < 60 && forward > 0) {
    car.lap += 1;
    events |= EVENT_LAP;
    if (lapTarget > 0 && car.lap >= lapTarget && !car.finished) {
      car.finished = true;
      events |= EVENT_FINISH;
    }
  }

  // The edge: past the asphalt plus a car half-width, the wall pushes the car back in,
  // scrubs speed and throws sparks.
  const limit = TRACK_HALF_WIDTH + 12;
  if (Math.abs(car.lateral) > limit) {
    const sample = TRACK.samples[car.seg];
    const sign = car.lateral > 0 ? 1 : -1;
    car.x = sample.x + sample.nx * limit * sign;
    car.y = sample.y + sample.ny * limit * sign;
    // Kill the outward part of the velocity.
    const outward = car.vx * sample.nx * sign + car.vy * sample.ny * sign;
    if (outward > 0) {
      car.vx -= sample.nx * sign * outward;
      car.vy -= sample.ny * sign * outward;
    }
    // A light scrub for the scrape: enough to feel, not enough to pin the car to
    // the wall. A spring pulls the car back onto the asphalt, so a car rubbed along
    // the wall works itself free instead of grinding there.
    car.vx -= sample.nx * sign * 260 * dt;
    car.vy -= sample.ny * sign * 260 * dt;
    car.vx *= 0.995;
    car.vy *= 0.995;
    car.scraping = true;
    events |= EVENT_SCRAPE;
  } else {
    car.scraping = false;
  }
  return events;
}

/** Push two overlapping cars apart and trade a little speed along the contact normal. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = COLLIDE_RADIUS * 2;
  if (dist === 0 || dist >= min) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (min - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const push = -rel * 0.35;
    a.vx -= nx * push;
    a.vy -= ny * push;
    b.vx += nx * push;
    b.vy += ny * push;
  }
  return true;
}

/**
 * The rival autopilot: aim at a point up the road, brake for the corner ahead, and
 * keep the field close — a rival far behind the leader gains a little pace, one far
 * ahead gives a little back, so the race stays a race to the line.
 */
export function aiDrive(car, leaderDistance) {
  const speed = Math.hypot(car.vx, car.vy);
  const forward = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  const offTrack = Math.abs(car.lateral) > TRACK_HALF_WIDTH;
  // Pure pursuit with a lookahead that grows with speed: a near target makes the
  // car weave and run wide; a far one keeps the steering calm through the corners.
  const lookahead = offTrack ? 170 : 100 + speed * 0.45;
  const ahead = pointAt(car.progress + lookahead);
  const lineOffset = offTrack ? 0 : clamp(-ahead.curve * 2600, -26, 26);
  const targetX = ahead.x + ahead.nx * (offTrack ? 0 : car.lane + lineOffset * 0.6);
  const targetY = ahead.y + ahead.ny * (offTrack ? 0 : car.lane + lineOffset * 0.6);
  const wantAngle = Math.atan2(targetY - car.y, targetX - car.x);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = clamp(diff * 1.7, -1, 1);
  if (offTrack) return { throttle: speed < 170 ? 1 : 0, brake: speed > 190 ? 1 : 0, steer };
  if (forward < -15) return { throttle: 1, brake: 0, steer };

  // The corner speed the tyres can hold: scan the road ahead for the worst bend in
  // the next stretch, so the car brakes for the second half of an S-bend in time.
  let worstBend = 0;
  for (let look = 80; look <= 420; look += 40) {
    const bend = Math.abs(pointAt(car.progress + look).curve);
    if (bend > worstBend) worstBend = bend;
  }
  const cornerSpeed = worstBend < 0.0004 ? PLAYER.topSpeed : Math.sqrt(300 / Math.max(worstBend, 0.0004));
  const gap = leaderDistance - raceDistance(car);
  const rubberBand = clamp(gap / 900, -0.07, 0.08);
  const targetSpeed = Math.min(PLAYER.topSpeed * car.skill, cornerSpeed * car.skill) * (1 + rubberBand);

  return {
    throttle: speed < targetSpeed ? 1 : 0,
    brake: speed > targetSpeed * 1.06 ? 1 : 0,
    steer,
  };
}

export { CAR_LENGTH, CAR_WIDTH, wrapDistance };
