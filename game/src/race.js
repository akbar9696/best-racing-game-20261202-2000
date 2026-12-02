// The race itself: the grid, the countdown lights, lap timing, positions, and the
// marks the cars leave behind. No drawing and no browser in here — the renderer reads
// this state, and the loop feeds it inputs. step() advances one fixed step and returns
// what happened as bit flags.

import { CAR_COUNT, COUNTDOWN_STEP, LAPS, PLAYER_CAR, RIVALS, STEP } from './config.js';
import { TRACK } from './track.js';
import { aiDrive, collideCars, createCar, EVENT_DRIFT, EVENT_FINISH, EVENT_LAP, EVENT_SCRAPE, raceDistance, stepCar } from './car.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

export const RACE_EVENT_LAP = 1;
export const RACE_EVENT_FINISH = 2;
export const RACE_EVENT_SCRAPE = 4;
export const RACE_EVENT_DRIFT = 8;

/** Grid slots: two columns, rows back from the line, player at the very back. Rows sit
 * 40 px apart so no two cars touch before the lights go out. */
function gridSlots() {
  const slots = [];
  const spacing = 40;
  const ahead = 20;
  for (let row = 0; row < 3; row += 1) {
    slots.push({ s: ahead + row * spacing, lateral: -20 });
    slots.push({ s: ahead + row * spacing, lateral: 20 });
  }
  return slots;
}

export function formatMs(ms) {
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function createRace(random) {
  const slots = gridSlots();
  const defs = [...RIVALS.map((r) => ({ ...r })), { ...PLAYER_CAR }];
  // Grid order: rivals first, player last; shuffle the rivals with the seeded random.
  const rivals = defs.slice(0, CAR_COUNT - 1);
  for (let i = rivals.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
  }
  const ordered = [...rivals, defs[CAR_COUNT - 1]];
  const cars = ordered.map((def, index) => {
    const slot = slots[index];
    const startIndex = Math.round((slot.s / TRACK.length) * TRACK.count) % TRACK.count;
    const heading = Math.atan2(TRACK.samples[startIndex].ty, TRACK.samples[startIndex].tx);
    return createCar(def, startIndex, slot.lateral, heading);
  });
  const player = cars[cars.length - 1];
  // Spread the rivals across the road so they do not all queue on one racing line.
  const lanes = [-30, -18, -6, 6, 18, 30];
  cars.forEach((car, index) => {
    car.lane = lanes[index % lanes.length];
  });

  const state = {
    screen: SCREEN_TITLE,
    cars,
    player,
    countdown: 0,
    lights: 0,
    raceMs: 0,
    lapStartMs: 0,
    lapTimes: [],
    bestLapMs: 0,
    positions: cars.map((_, i) => i),
    results: [],
    marks: [],
    sparks: [],
    puffs: [],
    shake: 0,
  };

  function reset() {
    const fresh = createRace(random);
    Object.assign(state, fresh.state);
  }

  /** Current running order, best first, by laps then distance along the loop. */
  function orderCars() {
    return [...state.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishMs - b.finishMs;
      return raceDistance(b) - raceDistance(a);
    });
  }

  function refreshPositions() {
    const ordered = orderCars();
    state.positions = state.cars.map((car) => ordered.indexOf(car) + 1);
  }

  function startCountdown() {
    state.screen = SCREEN_COUNTDOWN;
    state.countdown = COUNTDOWN_STEP * 3;
    state.lights = 3;
    state.raceMs = 0;
    state.lapStartMs = 0;
    state.lapTimes = [];
    state.bestLapMs = 0;
    state.results = [];
  }

  function beginRace() {
    state.screen = SCREEN_RACE;
    state.raceMs = 0;
    state.lapStartMs = 0;
  }

  function recordLap(car, atMs) {
    if (car !== state.player) return;
    const lapMs = atMs - state.lapStartMs;
    state.lapTimes.push(lapMs);
    if (state.bestLapMs === 0 || lapMs < state.bestLapMs) state.bestLapMs = lapMs;
    state.lapStartMs = atMs;
  }

  function recordFinish(car, atMs) {
    car.finishMs = atMs;
    state.results.push(car);
    if (car === state.player) {
      state.screen = SCREEN_RESULTS;
      if (state.lapTimes.length === 0) recordLap(car, atMs);
    }
  }

  function leaveMark(car) {
    // A short dark streak behind each rear wheel while the car slides.
    const rearX = car.x - Math.cos(car.angle) * 12;
    const rearY = car.y - Math.sin(car.angle) * 12;
    const px = -Math.sin(car.angle);
    const py = Math.cos(car.angle);
    for (const side of [-6, 6]) {
      state.marks.push({ x: rearX + px * side, y: rearY + py * side, angle: car.angle, life: 1 });
    }
    if (state.marks.length > 500) state.marks.splice(0, state.marks.length - 500);
  }

  function throwSparks(car) {
    for (let i = 0; i < 3; i += 1) {
      state.sparks.push({
        x: car.x + (random() - 0.5) * 20,
        y: car.y + (random() - 0.5) * 20,
        vx: (random() - 0.5) * 260,
        vy: (random() - 0.5) * 260,
        life: 0.35,
      });
    }
    state.shake = 0.35;
  }

  /**
   * One fixed step. `drive` is the player's { throttle, brake, steer }; the rivals
   * drive themselves. Returns race event flags for sound and announcements.
   */
  function step(drive, dt) {
    let events = 0;
    if (state.screen === SCREEN_COUNTDOWN) {
      state.countdown -= dt;
      state.lights = state.countdown > COUNTDOWN_STEP * 2 ? 3 : state.countdown > COUNTDOWN_STEP ? 2 : state.countdown > 0 ? 1 : 0;
      if (state.countdown <= 0) beginRace();
      return events;
    }
    if (state.screen !== SCREEN_RACE) return events;

    state.raceMs += dt * 1000;
    const leader = orderCars()[0];
    const leaderDistance = raceDistance(leader);

    for (const car of state.cars) {
      const input = car === state.player ? drive : aiDrive(car, leaderDistance);
      const carEvents = stepCar(car, input, dt, LAPS);
      if (carEvents & EVENT_DRIFT) {
        leaveMark(car);
        events |= RACE_EVENT_DRIFT;
      }
      if (carEvents & EVENT_SCRAPE) {
        throwSparks(car);
        events |= RACE_EVENT_SCRAPE;
      }
      if (carEvents & EVENT_LAP) {
        recordLap(car, state.raceMs);
        events |= RACE_EVENT_LAP;
      }
      if (carEvents & EVENT_FINISH) {
        recordFinish(car, state.raceMs);
        events |= RACE_EVENT_FINISH;
      }
    }
    for (let i = 0; i < state.cars.length; i += 1) {
      for (let j = i + 1; j < state.cars.length; j += 1) collideCars(state.cars[i], state.cars[j]);
    }
    refreshPositions();
    for (const mark of state.marks) mark.life -= dt * 0.08;
    state.marks = state.marks.filter((m) => m.life > 0);
    for (const spark of state.sparks) {
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.life -= dt;
    }
    state.sparks = state.sparks.filter((s) => s.life > 0);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    return events;
  }

  /** The player's standing (1-based) and lap, for the HUD. */
  function playerStanding() {
    const index = state.cars.indexOf(state.player);
    return {
      position: state.positions[index],
      lap: Math.min(Math.max(state.player.lap + 1, 1), LAPS),
      speedKmh: Math.round(Math.hypot(state.player.vx, state.player.vy) * 0.46),
    };
  }

  refreshPositions();
  return { state, reset, step, startCountdown, orderCars, playerStanding, formatMs };
}
