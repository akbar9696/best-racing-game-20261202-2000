[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/akbar9696/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/akbar9696/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sunset Apex GP

A six-car, three-lap top-down circuit racer, built for the
[make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

One sunset circuit with a shape worth remembering: a long start straight, a fast
right-hand sweeper, a tight chicane across the top, a hairpin at the far left, and a
downhill run back to the line. Brake late for the hairpin, drift the chicane, and
hold the field together to the chequered flag.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). Keyboard: steer with ← → (or A D), accelerate with ↑ (or W), brake and
reverse with ↓ (or S), pause with P, instant restart with R. Mouse and touch:
hold the left or right half of the screen to steer, the bottom strip to brake.

- 6 cars on the grid (you start at the back), 3 laps, live positions
- Lap counter, speed readout in km/h, race clock and best lap
- Countdown lights (3-2-1-GO), drift tyre marks, wall sparks, speed lines
- Rival AI that brakes for corners, takes a racing line, and rubber-bands so the
  field stays close for the whole race
- Synthesised engine and tyre sounds (WebAudio, no audio files)

## Screenshots

The four screenshots in `screenshots/` are real renders of the game itself, staged
with `?shot=start|play|clash|end&seed=7` — the same seed always gives the same
frame. Re-take them with the playtest script in this repo's history, or open the
URLs directly in a browser.

## Structure

- `game/src/config.js` — every tuning number and colour
- `game/src/track.js` — the circuit: a closed Catmull-Rom loop, sampled and measured
- `game/src/car.js` — arcade car physics and the rival autopilot
- `game/src/race.js` — the grid, countdown, lap timing, positions, results
- `game/src/render.js` — drawing only: track, cars, HUD, panels
- `game/src/input.js` — keyboard, mouse and touch
- `game/src/audio.js` — synthesised engine, skid and beeps (WebAudio)
- `game/src/shots.js` — the screenshot scenes
- `game/src/main.js` — boot and the fixed-step loop
- `main.ts` — copies `game/` + `screenshots/` and writes `dossier.json`

## License

MIT. See `LICENSE`.
