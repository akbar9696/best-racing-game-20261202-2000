// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, countdown, race, paused and
// results. Engine and skid sounds follow the player's car.
//
// ?seed=N fixes the rival shuffle. ?shot=start|play|clash|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot. ?demo=1 hands the player's car to the autopilot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, RACE_EVENT_FINISH, RACE_EVENT_SCRAPE, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './race.js';
import { aiDrive, raceDistance } from './car.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createShotRace, stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const demo = params.get('demo') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

if (shot) {
  const race = createShotRace(seed);
  const scene = stageShot(shot, race);
  const renderer = createRenderer(canvas);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  runGame();
}

function runGame() {
  const race = createRace(createRandom(seed));
  const renderer = createRenderer(canvas);
  const input = createInput(canvas);
  const state = race.state;
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastLights = -1;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    race.startCountdown();
    screen = SCREEN_COUNTDOWN;
    lastLights = 3;
    announce('Lights out in three, two, one.');
  }

  function restartRace() {
    audio.unlock();
    race.reset();
    race.startCountdown();
    screen = SCREEN_COUNTDOWN;
    lastLights = 3;
    announce('Restart. Lights out in three, two, one.');
  }

  function finishRace() {
    screen = SCREEN_RESULTS;
    const player = state.player;
    if (player.finished) {
      if (best === 0 || player.finishMs < best) {
        best = player.finishMs;
        saveBest(best);
      }
      audio.finishJingle();
      announce(`Finished P${race.playerStanding().position}. Time ${race.formatMs(player.finishMs)}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_RESULTS || screen === SCREEN_PAUSED)) {
      restartRace();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startRace();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_RESULTS) restartRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      audio.silence();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_RACE;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    if (screen === SCREEN_COUNTDOWN) {
      race.step(input.drive(), STEP);
      if (state.lights !== lastLights) {
        audio.countdownBeep(state.lights);
        lastLights = state.lights;
      }
      if (state.screen === SCREEN_RACE) {
        screen = SCREEN_RACE;
        announce('Go! Race on.');
      }
      return;
    }
    const drive = demo ? aiDrive(state.player, raceDistance(race.orderCars()[0])) : input.drive();
    const events = race.step(drive, STEP);
    const player = state.player;
    const speed = Math.hypot(player.vx, player.vy);
    audio.engine(speed, drive.throttle);
    audio.skid(player.drifting ? 0.8 : player.scraping ? 0.5 : 0);
    if (events & RACE_EVENT_FINISH && player.finished) finishRace();
    else if (events & RACE_EVENT_SCRAPE) announce('Scraped the wall.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
      step();
      accumulator -= STEP;
    }
    if (screen === SCREEN_PAUSED || screen === SCREEN_RESULTS) accumulator = 0;
    renderer.draw(race, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      audio.silence();
      announce('Paused.');
    }
  });

  // The demo hook the playtest uses: read the live state without touching the page.
  window.SUNSET_APEX = {
    snapshot() {
      const standing = race.playerStanding();
      return {
        screen,
        lap: standing.lap,
        position: standing.position,
        speedKmh: standing.speedKmh,
        raceMs: Math.round(state.raceMs),
        finished: state.player.finished,
        marks: state.marks.length,
        results: race.orderCars().map((car) => car.name),
        px: Math.round(state.player.x),
        py: Math.round(state.player.y),
        pang: Math.round((state.player.angle * 180) / Math.PI),
        plat: Math.round(state.player.lateral),
        pprog: Math.round(state.player.progress),
        drive: input.drive(),
      };
    },
    start: startRace,
  };

  announce('Sunset Apex GP. Press Space or click to start.');
  requestAnimationFrame(frame);
}
