// Drawing only: the race state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. The whole circuit stays on screen at once — the track's shape is
// the first thing the eye reads — with the HUD kept in a bar above the road.

import { FIELD, FONT, LAPS, PALETTE } from './config.js';
import { TRACK, pointAt } from './track.js';
import { SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, formatMs } from './race.js';
import { createRandom } from './random.js';

const HUD_HEIGHT = 60;
const CAR_LENGTH = 30;
const CAR_WIDTH = 16;

/** A seeded decoration set: grass speckles, trees and grandstands, fixed at boot. */
function decorate(random) {
  const speckles = [];
  for (let i = 0; i < 420; i += 1) {
    speckles.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 1 + random() * 2.2, dark: random() < 0.5 });
  }
  const trees = [];
  let tries = 0;
  while (trees.length < 26 && tries < 600) {
    tries += 1;
    const x = 30 + random() * (FIELD.width - 60);
    const y = HUD_HEIGHT + 20 + random() * (FIELD.height - HUD_HEIGHT - 40);
    let clear = true;
    for (let i = 0; i < TRACK.count; i += 16) {
      const s = TRACK.samples[i];
      if (Math.hypot(x - s.x, y - s.y) < TRACK.halfWidth + 46) {
        clear = false;
        break;
      }
    }
    if (clear) trees.push({ x, y, r: 9 + random() * 7 });
  }
  return { speckles, trees };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const decor = decorate(createRandom(20261203));
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `700 ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function textPlain(value, x, y, size, color, align, baseline) {
    if (!fonts.has('p' + size)) fonts.set('p' + size, `${size}px ${FONT}`);
    context.font = fonts.get('p' + size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawGrass() {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const speck of decor.speckles) {
      context.fillStyle = speck.dark ? PALETTE.grassDark : 'rgba(255,255,255,0.05)';
      context.beginPath();
      context.arc(speck.x, speck.y, speck.r, 0, Math.PI * 2);
      context.fill();
    }
    // Sand traps outside the two hardest corners.
    for (const [sx, sy, sr] of [[1120, 300, 42], [300, 330, 38]]) {
      context.fillStyle = PALETTE.sand;
      context.beginPath();
      context.arc(sx, sy, sr, 0, Math.PI * 2);
      context.fill();
    }
    for (const tree of decor.trees) {
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.beginPath();
      context.arc(tree.x + 3, tree.y + 4, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.treeLight;
      context.beginPath();
      context.arc(tree.x - tree.r * 0.25, tree.y - tree.r * 0.25, tree.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }
    // Grandstand along the start straight, crowd dots and all.
    context.fillStyle = PALETTE.stand;
    context.fillRect(470, 648, 340, 34);
    context.fillStyle = PALETTE.crowd;
    for (let i = 0; i < 46; i += 1) {
      context.fillRect(478 + (i % 23) * 14, 654 + Math.floor(i / 23) * 12, 7, 7);
    }
    textPlain('SUNSET APEX GRANDSTAND', 640, 642, 13, PALETTE.muted, 'center', 'alphabetic');
  }

  function traceCentreline() {
    context.beginPath();
    context.moveTo(TRACK.samples[0].x, TRACK.samples[0].y);
    for (let i = 1; i < TRACK.count; i += 1) context.lineTo(TRACK.samples[i].x, TRACK.samples[i].y);
    context.closePath();
  }

  function drawTrack() {
    // Asphalt band.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK.halfWidth * 2;
    traceCentreline();
    context.stroke();
    // White edge lines.
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 3;
    for (const side of [-1, 1]) {
      context.beginPath();
      for (let i = 0; i <= TRACK.count; i += 1) {
        const s = TRACK.samples[i % TRACK.count];
        const x = s.x + s.nx * TRACK.halfWidth * side;
        const y = s.y + s.ny * TRACK.halfWidth * side;
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.stroke();
    }
    // Centre dashes.
    context.strokeStyle = 'rgba(232,230,223,0.35)';
    context.lineWidth = 2;
    context.setLineDash([18, 26]);
    traceCentreline();
    context.stroke();
    context.setLineDash([]);
    // Red/white curbs where the road bends hardest.
    for (let i = 0; i < TRACK.count; i += 1) {
      const s = TRACK.samples[i];
      if (Math.abs(s.curve) < 0.0011) continue;
      const red = Math.floor(i / 6) % 2 === 0;
      context.fillStyle = red ? PALETTE.curbRed : PALETTE.curbWhite;
      for (const side of [-1, 1]) {
        const cx = s.x + s.nx * (TRACK.halfWidth - 2) * side;
        const cy = s.y + s.ny * (TRACK.halfWidth - 2) * side;
        context.save();
        context.translate(cx, cy);
        context.rotate(Math.atan2(s.ty, s.tx));
        context.fillRect(-2.5, -5, 5, 10);
        context.restore();
      }
    }
    // The start/finish line: a checkered band across the road at sample 0.
    const start = TRACK.samples[0];
    const cols = 8;
    const cell = (TRACK.halfWidth * 2) / cols;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        context.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f3ea';
        context.save();
        context.translate(start.x + start.tx * (row * 7 - 7), start.y + start.ty * (row * 7 - 7));
        context.rotate(Math.atan2(start.ty, start.tx));
        context.fillRect(-TRACK.halfWidth + col * cell, -3.5, cell, 7);
        context.restore();
      }
    }
  }

  function drawMarks(state) {
    for (const mark of state.marks) {
      context.save();
      context.globalAlpha = Math.min(0.55, mark.life * 0.55);
      context.translate(mark.x, mark.y);
      context.rotate(mark.angle);
      context.fillStyle = '#101010';
      context.fillRect(-9, -2, 18, 4);
      context.restore();
    }
    context.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    if (isPlayer) {
      context.strokeStyle = 'rgba(255,255,255,0.9)';
      context.lineWidth = 2;
      context.beginPath();
      context.roundRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 3, CAR_LENGTH + 6, CAR_WIDTH + 6, 7);
      context.stroke();
    }
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.roundRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH, 5);
    context.fill();
    // Body: nose, cockpit, rear wing, in the car's own colour.
    context.fillStyle = car.color;
    context.beginPath();
    context.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 5);
    context.fill();
    context.beginPath();
    context.moveTo(CAR_LENGTH / 2, 0);
    context.lineTo(CAR_LENGTH / 2 - 8, -CAR_WIDTH / 2 + 2);
    context.lineTo(CAR_LENGTH / 2 - 8, CAR_WIDTH / 2 - 2);
    context.closePath();
    context.fill();
    context.fillStyle = '#14181d';
    context.beginPath();
    context.roundRect(-4, -CAR_WIDTH / 2 + 3, 9, CAR_WIDTH - 6, 3);
    context.fill();
    context.fillStyle = car.color;
    context.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 4, CAR_WIDTH + 2);
    // Number on the nose.
    context.fillStyle = '#ffffff';
    context.font = `700 9px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(car.name.slice(0, 2), 6, 0.5);
    context.restore();
    // Name tag above the car, so the field reads at a glance.
    textPlain(car.name, car.x, car.y - 16, 11, isPlayer ? '#ffffff' : 'rgba(244,241,232,0.85)', 'center', 'alphabetic');
  }

  function drawSparks(state) {
    for (const spark of state.sparks) {
      context.globalAlpha = Math.min(1, spark.life * 3);
      context.fillStyle = '#ffd76a';
      context.fillRect(spark.x - 1.5, spark.y - 1.5, 3, 3);
    }
    context.globalAlpha = 1;
  }

  function drawSpeedLines(state) {
    const player = state.player;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed < 430) return;
    const alpha = Math.min(0.5, (speed - 430) / 400);
    context.strokeStyle = `rgba(255,255,255,${alpha})`;
    context.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const t = i / 5;
      const bx = player.x - player.vx * 0.06 * (1 + t);
      const by = player.y - player.vy * 0.06 * (1 + t);
      const off = (i - 2) * 14;
      const nx = -player.vy / (speed || 1);
      const ny = player.vx / (speed || 1);
      context.beginPath();
      context.moveTo(bx + nx * off, by + ny * off);
      context.lineTo(bx + nx * off - player.vx * 0.03, by + ny * off - player.vy * 0.03);
      context.stroke();
    }
  }

  function drawHud(race, state) {
    const standing = race.playerStanding();
    const ordered = race.orderCars();
    context.fillStyle = 'rgba(16,20,24,0.88)';
    context.fillRect(0, 0, FIELD.width, HUD_HEIGHT);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, HUD_HEIGHT, FIELD.width, 2);
    // Lap.
    textPlain('LAP', 20, 16, 12, PALETTE.muted, 'left', 'top');
    text(`${standing.lap}/${LAPS}`, 20, 30, 26, PALETTE.text, 'left', 'top');
    // Position.
    textPlain('POS', 130, 16, 12, PALETTE.muted, 'left', 'top');
    text(`P${standing.position}/6`, 130, 30, 26, standing.position <= 3 ? PALETTE.gold : PALETTE.text, 'left', 'top');
    // Running order chips, centre.
    let chipX = 300;
    for (let i = 0; i < ordered.length; i += 1) {
      const car = ordered[i];
      const isPlayer = car === state.player;
      context.fillStyle = isPlayer ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)';
      context.beginPath();
      context.roundRect(chipX, 14, 62, 32, 6);
      context.fill();
      context.fillStyle = car.color;
      context.fillRect(chipX + 6, 25, 10, 10);
      textPlain(`${i + 1} ${car.name}`, chipX + 21, 22, 13, PALETTE.text, 'left', 'top');
      chipX += 70;
    }
    // Speed and time, right: the number is right-aligned so it never runs into
    // the km/h unit, and the clock gets its own clear column.
    textPlain('SPEED', FIELD.width - 268, 16, 12, PALETTE.muted, 'left', 'top');
    text(`${standing.speedKmh}`, FIELD.width - 186, 28, 28, PALETTE.speed, 'right', 'top');
    textPlain('km/h', FIELD.width - 178, 40, 13, PALETTE.muted, 'left', 'top');
    textPlain('TIME', FIELD.width - 128, 16, 12, PALETTE.muted, 'left', 'top');
    textPlain(formatMs(state.raceMs), FIELD.width - 128, 32, 15, PALETTE.text, 'left', 'top');
  }

  function drawLights(state) {
    const cx = FIELD.width / 2;
    const cy = 150;
    context.fillStyle = 'rgba(16,20,24,0.85)';
    context.beginPath();
    context.roundRect(cx - 110, cy - 34, 220, 68, 12);
    context.fill();
    for (let i = 0; i < 3; i += 1) {
      const lit = state.lights === 0 ? true : i < 4 - state.lights;
      context.fillStyle = state.lights === 0 ? '#37d67a' : lit ? '#ff3b30' : '#3a2020';
      context.beginPath();
      context.arc(cx - 64 + i * 64, cy, 22, 0, Math.PI * 2);
      context.fill();
    }
    if (state.lights === 0) text('GO!', cx, cy + 78, 44, '#37d67a', 'center', 'top');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10,12,14,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = accent ?? PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    text(title, FIELD.width / 2, y + 58, 44, PALETTE.text, 'center', 'alphabetic');
    for (let i = 0; i < lines.length; i += 1) {
      textPlain(lines[i], FIELD.width / 2, y + 108 + i * 34, 19, PALETTE.muted, 'center', 'alphabetic');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 21, PALETTE.gold, 'center', 'alphabetic');
  }

  function drawResults(race, state, best) {
    const standing = race.playerStanding();
    const ordered = race.orderCars();
    const lines = ordered.map((car, i) => {
      const time = car.finished ? formatMs(car.finishMs) : `LAP ${Math.min(car.lap + 1, LAPS)}/${LAPS}`;
      return `${i + 1}. ${car.name}   ${time}`;
    });
    const extra = state.bestLapMs > 0 ? `Best lap ${formatMs(state.bestLapMs)}` : '';
    const bestLine = best > 0 ? `Best race ${formatMs(best)}` : '';
    drawPanel(
      standing.position === 1 ? 'YOU WIN!' : `P${standing.position} — RACE OVER`,
      [...lines, '', extra, bestLine].filter((l) => l !== ''),
      'Press R or click to race again',
      standing.position === 1 ? PALETTE.gold : PALETTE.panelEdge,
    );
  }

  /** Paint one frame: the field, the cars, then the HUD or a panel for the screen. */
  function draw(race, screen, best) {
    const state = race.state;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeMag = state.shake > 0 ? state.shake * 7 : 0;
    // Deterministic wobble from the race clock, so a staged shot repeats exactly.
    const shakeX = Math.sin(state.raceMs * 0.091) * shakeMag;
    const shakeY = Math.cos(state.raceMs * 0.113) * shakeMag;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawGrass();
    drawTrack();
    drawMarks(state);
    for (const car of state.cars) drawCar(car, car === state.player);
    drawSparks(state);
    drawSpeedLines(state);
    if (screen === SCREEN_TITLE) {
      const bestLine = best > 0 ? `Best race ${formatMs(best)}` : '';
      drawPanel(
        'SUNSET APEX GP',
        ['6 cars. 3 laps. One sunset circuit.', 'Brake late for the hairpin. Drift the chicane.', 'First across the line wins.', bestLine].filter((l) => l !== ''),
        'Press Space or click to start  •  Steer ← →  •  Gas ↑  •  Brake ↓',
      );
      return;
    }
    drawHud(race, state);
    if (screen === SCREEN_COUNTDOWN) drawLights(state);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The field waits for you.'], 'Press P to resume  •  R to restart');
    } else if (screen === SCREEN_RESULTS) {
      drawResults(race, state, best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
