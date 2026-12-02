// The screenshot scenes behind ?shot=start|play|clash|end. Each one plays the real
// rules forward from a fresh race for a fixed number of steps, steered by the same
// rival autopilot that drives the other cars, so the frame is what a short race really
// looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { createRace, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './race.js';
import { aiDrive, raceDistance } from './car.js';
import { createRandom } from './random.js';

/** Seconds each scene simulates before the frame is taken. */
const SCENES = {
  start: { screen: SCREEN_TITLE, seconds: 0 },
  play: { seconds: 13 },
  clash: { seconds: 24 },
  end: { seconds: 400 },
};

/**
 * Set `race` to the named scene and return the screen to draw over it. The start
 * scene shows the grid under the title panel; the others run the countdown, then race
 * the player's car with the autopilot until the scene's time is up (or the player
 * finishes, for the end scene).
 */
export function stageShot(name, race) {
  const scene = SCENES[name] ?? SCENES.start;
  const state = race.state;
  if (scene.screen === SCREEN_TITLE) return { screen: SCREEN_TITLE };
  race.startCountdown();
  // Skip the lights: jump straight to racing.
  state.screen = SCREEN_RACE;
  state.countdown = 0;
  state.lights = 0;
  const steps = Math.floor(scene.seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (state.screen !== SCREEN_RACE) break;
    const leader = race.orderCars()[0];
    const drive = aiDrive(state.player, raceDistance(leader));
    race.step(drive, STEP);
  }
  return { screen: state.screen === SCREEN_RESULTS ? SCREEN_RESULTS : SCREEN_RACE };
}

/** A fresh race from a fixed seed, for the shot scenes. */
export function createShotRace(seed) {
  return createRace(createRandom(seed));
}

export { SCREEN_COUNTDOWN };
