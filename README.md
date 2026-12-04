![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)
![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/indra260/space-exploration-game/rank.svg)
![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/indra260/space-exploration-game/reward.svg)

# Ember Reach — A Starlight Survey

A 2D canvas space exploration game, built for the [make.fun bounty “Make the best space exploration game”](https://make.fun/competitions/best-space-exploration-game-20261204-1200).

You are the survey skiff **Mothlight**, one pilot with one tank of fuel and twelve sols to chart the **Ember Reach** — ten uncharted worlds, anomalies and three lost artifacts that change what your ship can do.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and visit http://localhost:8080). No network, no build step, no install.

| Key / mouse | Action |
|---|---|
| W / ↑ | Thrust (burns fuel — every burn is a decision) |
| A / D / ← / → | Steer |
| S / ↓ | Brake |
| E | Scan the nearest world in range (costs fuel, reveals its site) |
| F | Land when close and slow — collect ore, biomass, crystal or relics |
| Click a world | Autopilot plots a course and flies you there |
| Click empty space | Cancel autopilot |
| M | Mute / unmute sound |
| R | Restart the survey |
| Enter | Launch from the title screen |

## The mission

- **Fuel and time are the route costs.** Thrusting burns fuel; the mission clock never stops. A long detour to a far world can strand you.
- **Scanning reveals sites.** Each world hides a named site — the Whispering Canopy, the Sunken Freighter, the Prism Garden — and scanning it writes a discovery to the log.
- **Discoveries change the next move.** Three artifacts sleep on three worlds: the **Ion Scoop** (half fuel burn), the **Long-Range Array** (double scan reach) and **Cargo Racks** (bigger hauls). Finding one rewrites your route plan.
- **Haul and sell.** Land to collect cargo, then dock at **Haven Station** to sell it and refuel. Run dry far from home and the survey ends adrift.
- **Win:** chart all 10 sites and bring the Mothlight home before SOL 12 ends.

## The Reach

Haven Station · Vireo Prime · Kestrel's Rest · Ashen Maw · Thalassa Deep · Cinder Hollow · Lumen Reef · Frostbite Spur · Gallowglass · The Wandering Signal · Derelict Ark — all original names, art and sound. Music and effects are synthesized live with WebAudio; nothing is downloaded.

## Files

- `game/index.html` — the page; `game/src/` — one clear job per file: `main.js` (loop + state), `ship.js` (thrust/drift), `world.js` (seeded star map), `scan.js` (scan + discovery), `resources.js` (fuel/time/economy), `render.js` (canvas drawing + HUD + log), `input.js` (keyboard + mouse), `log.js` (discovery log), `audio.js` (procedural sound), `shots.js` (deterministic screenshot scenes), `random.js` (seeded RNG).
- `main.ts` — copies `game/` + `screenshots/` to `/output` and writes `dossier.json` (run: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`).
- `screenshots/` — renders of the real game: `1-cover.jpg` (cover), `2-scan.jpg`, `3-home.jpg`, staged with `?shot=<name>&seed=1`.
- `shots.json` — the deterministic shot list used to capture them.
- `vendor/makefun-game.ts` — the make.fun library, copied unchanged from the kit.

## License

MIT — see `LICENSE`.
