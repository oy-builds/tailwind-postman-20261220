[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/oy-builds/tailwind-postman-20261220/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/oy-builds/tailwind-postman-20261220/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

# Tailwind Postman

A dawn mail flight over the Bramblewick archipelago, built for
[Make the best flight game](https://make.fun/c/best-flight-game-20261220-1200).

One red mail plane, three island villages, and a crosswind that reads your
parcels before the villagers do. The sortie runs four legs:

1. **First light departure** — full throttle down the Bramblewick strip,
   rotate past 70 kt, climb through 1,000 ft.
2. **The sky-ring slalom** — thread five brass rings over the sound, banking
   early against a veering, gusting wind.
3. **Mail for three villages** — drop a parcel into each painted ground ring.
   The little red canopy drifts downwind while it falls, so lead the wind
   arrow or the fish get the post.
4. **Bring her home** — a graded landing on the home strip: aligned, gentle,
   flared over the numbers, with whatever fuel and hull you have left.

Throttle and turn discipline matter: controls bite with airflow, climbing
bleeds speed, a stall drops the nose, thermals over sunlit fields give free
height, and fuel burn turns every detour into a decision. Chase and cockpit
cameras (C), a compass ribbon, speed and altitude tapes, lit cockpit gauges,
a chart inset, procedural engine and slipstream sound, and an S–D sortie
grade at the end.

## Play

Serve `game/` with any static HTTP server and open `index.html` in a desktop
browser — no build step, no network requests, no libraries.

- W/S or Up/Down — pitch (S eases back and climbs)
- A/D or Left/Right — bank and turn
- Shift / Ctrl or mouse wheel — throttle
- Space — drop parcel · C — cockpit/chase · P — pause · R — restart · M — mute
- Mouse drag — steer

## Layout

- `game/index.html`, `game/style.css` — page and paper brief
- `game/src/world.js` — archipelago, strip, rings, targets, thermals, scatter
- `game/src/flight.js` — flight model: energy, stall, wind, fuel, parcels
- `game/src/missions.js` — the four-leg sortie and grading
- `game/src/render.js` — software 3D renderer (terrain, villages, the plane)
- `game/src/hud.js` — tapes, compass, chart, cockpit instruments
- `game/src/audio.js` — procedural engine, wind and chimes
- `game/src/main.js` — state machine, input, frame loop, screenshot poses
- `main.ts` — hands `game/` and `screenshots/` in with the vendored dossier
  library (`vendor/makefun-game.ts`, from the kit, unchanged)

Hand in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
