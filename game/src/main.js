// main.js — the game loop and state machine for Ember Reach. Wires the ship,
// the world, scanning, resources, input, sound and rendering together, and
// owns the phase flow: title → playing → complete / stranded.
import { createWorld, nearestBody, STATION, surveyTargets } from './world.js';
import { createShip, stepShip, setAutopilot, clearAutopilot, stopShip } from './ship.js';
import { createResources, tickClock, sellCargo, refuel, spendFuel, damageHull, missionOver, clockText, ECONOMY } from './resources.js';
import { createSurvey, tryScan, tryLand, fuelMultiplier, scanRange } from './scan.js';
import { createLog } from './log.js';
import { createInput, readControls, consumePress, endFrame } from './input.js';
import { createAudio } from './audio.js';
import { render, cameraFor } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function newGame(seed = 7) {
  const world = createWorld(seed);
  const ship = createShip();
  const res = createResources();
  const survey = createSurvey();
  const log = createLog();
  const audio = createAudio();
  return {
    world,
    ship,
    res,
    survey,
    log,
    audio,
    phase: 'title',
    prompt: '',
    time: 0,
    seed,
    paused: false,
    frozen: false, // screenshot mode: render the staged scene, never advance it
  };
}

let state = newGame(7);

// Deterministic screenshot mode: ?shot=cover&seed=1 stages a fixed scene.
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
if (!Number.isNaN(seedParam) && seedParam > 0) {
  state = newGame(seedParam);
}
if (shotName) {
  applyShot(state, shotName);
  state.phase = 'playing';
  state.frozen = true; // the staged scene holds still for the screenshot
}

// Playtest handle: ?debug=1 exposes read-only state for automated QA.
// It changes nothing about the game; it only lets a test script observe it.
if (params.get('debug') === '1') {
  window.__emberReach = {
    get phase() { return state.phase; },
    get fuel() { return state.res.fuel; },
    get credits() { return state.res.credits; },
    get hull() { return state.res.hull; },
    get scanned() { return state.survey.scannedCount; },
    get visited() { return state.survey.visitedCount; },
    get logCount() { return state.log.entries.length; },
    ship() {
      return { x: state.ship.x, y: state.ship.y, vx: state.ship.vx, vy: state.ship.vy, speed: state.ship.speed(), angle: state.ship.angle };
    },
    get autopilot() { return state.ship.autopilot ? state.ship.autopilot.id : null; },
    get docked() { return state.ship.docked; },
    homeGap() {
      return Math.hypot(state.ship.x - STATION.x, state.ship.y - STATION.y) - STATION.radius;
    },
    screenOf(bodyId) {
      const b = state.world.bodies.find((w) => w.id === bodyId);
      if (!b) return null;
      const cam = cameraFor(state.ship);
      return { x: b.x - cam.x, y: b.y - cam.y, radius: b.radius };
    },
  };
}

const input = createInput(canvas);
let last = performance.now();

function startGame() {
  state.phase = 'playing';
  state.log.add('info', 'Launched from Haven Station. The Reach is open — chart 10 sites in 12 sols.', clockText(state.res));
  state.audio.unlock();
  state.audio.uiClick();
}

function restart() {
  const seed = state.seed;
  state = newGame(seed);
  state.phase = 'playing';
  state.log.add('info', 'Launched from Haven Station. The Reach is open — chart 10 sites in 12 sols.', clockText(state.res));
}

function checkWin(state) {
  const targets = surveyTargets(state.world);
  const allScanned = targets.every((b) => b.scanned);
  if (!allScanned) return false;
  // The survey is complete once every site is charted and the skiff is home.
  const nearHome = Math.hypot(state.ship.x - STATION.x, state.ship.y - STATION.y) < STATION.radius + 60;
  return nearHome && state.ship.speed() < 40;
}

function update(dt) {
  state.time += dt;
  if (state.phase === 'title') {
    if (consumePress(input, 'confirm') || input.mouse.clicked) {
      startGame();
    }
    return;
  }
  if (state.phase === 'complete' || state.phase === 'stranded') {
    if (consumePress(input, 'restart')) restart();
    return;
  }

  // Pause freezes the clock, the ship and the rocks — P resumes.
  if (consumePress(input, 'pause')) {
    state.paused = !state.paused;
    state.audio.thrustStop();
  }
  if (state.paused) return;

  tickClock(state.res, dt);
  if (missionOver(state.res)) {
    state.phase = 'stranded';
    state.audio.warn();
    return;
  }

  // Docking: slow and close to Haven sells cargo and refuels. The window is
  // generous on purpose — a pilot who flew all the way home at docking
  // speed should not bounce off the station for want of a few pixels.
  const homeGap = Math.hypot(state.ship.x - STATION.x, state.ship.y - STATION.y) - STATION.radius;
  if (homeGap < 60 && state.ship.speed() < 50) {
    if (!state.ship.docked) {
      state.ship.docked = true;
      const earned = sellCargo(state.res);
      const fuel = refuel(state.res);
      state.log.add('good', `DOCKED — Haven Station: sold cargo for ${earned} credits, refuelled ${fuel.bought} fuel (${fuel.cost} cr).`, clockText(state.res));
      state.audio.dock();
      stopShip(state.ship);
    }
  } else {
    state.ship.docked = false;
  }

  // Mouse: click a world to autopilot there; click empty space to cancel.
  if (input.mouse.clicked) {
    state.audio.unlock();
    const click = input.mouse.clicked;
    const cam = cameraFor(state.ship);
    const wx = click.x + cam.x;
    const wy = click.y + cam.y;
    let target = null;
    for (const b of state.world.bodies) {
      if (Math.hypot(wx - b.x, wy - b.y) < b.radius + 30) target = b;
    }
    if (target) {
      setAutopilot(state.ship, target);
      state.log.add('info', `Course plotted to ${target.name}. Autopilot engaged.`, clockText(state.res));
    } else {
      clearAutopilot(state.ship);
    }
  }

  // One-off actions.
  if (consumePress(input, 'scan')) {
    const result = tryScan(state);
    if (result.ok) {
      state.audio.scan();
      state.ship.scanPulse = 1;
      if (!result.repeat) state.audio.discovery();
    } else {
      state.audio.warn();
    }
  }
  if (consumePress(input, 'land')) {
    const result = tryLand(state);
    if (result.ok && result.docked) {
      state.audio.dock();
    } else if (result.ok) {
      state.audio.land();
      if (result.artifact) state.audio.artifact();
    } else {
      state.audio.warn();
    }
  }
  if (consumePress(input, 'mute')) {
    const muted = state.audio.toggleMute();
    state.log.add('info', muted ? 'Sound muted.' : 'Sound on.', clockText(state.res));
  }
  if (consumePress(input, 'restart')) restart();
  if (consumePress(input, 'cancel')) clearAutopilot(state.ship);

  // Physics, charged for fuel at the survey's efficiency.
  const controls = readControls(input);
  if (controls.thrust || controls.left || controls.right || controls.brake) {
    clearAutopilot(state.ship);
  }
  const burned = stepShip(state.ship, controls, dt, state.world);
  if (burned > 0) {
    spendFuel(state.res, burned * fuelMultiplier(state.survey));
  }
  state.audio.thrust(state.ship.thrusting && state.phase === 'playing');
  if (state.ship.scanPulse) {
    state.ship.scanPulse = Math.max(0, state.ship.scanPulse - dt * 1.4);
  }

  // Rocks: a bump dents the hull and nudges the ship.
  for (const rock of state.world.rocks) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
    if (rock.x < 40 || rock.x > 4160) rock.vx *= -1;
    if (rock.y < 40 || rock.y > 2960) rock.vy *= -1;
    const d = Math.hypot(state.ship.x - rock.x, state.ship.y - rock.y);
    if (d < 14 + rock.r) {
      const alive = damageHull(state.res, ECONOMY.rockDamage);
      state.ship.vx = (state.ship.x - rock.x) / d * 120;
      state.ship.vy = (state.ship.y - rock.y) / d * 120;
      rock.vx *= -1;
      rock.vy *= -1;
      state.log.add('warn', `Hull strike — rock impact, −${ECONOMY.rockDamage} hull.`, clockText(state.res));
      state.audio.warn();
      if (!alive) {
        state.phase = 'stranded';
        state.audio.thrustStop();
        return;
      }
    }
  }

  // Context prompt: what the nearest world offers right now. Landing is
  // only offered when the ship is actually close and slow enough to land;
  // anything else is guidance, never a key that would fail.
  const { body, gap } = nearestBody(state.world, state.ship.x, state.ship.y);
  if (body) {
    const range = scanRange(state.survey);
    if (body.id === 'haven' && gap < 60 && state.ship.speed() < 50) {
      state.prompt = 'DOCKED — CARGO SOLD · TANK FULL';
    } else if (gap <= 26 && body.kind !== 'anomaly' && body.id !== 'haven') {
      state.prompt = state.ship.speed() <= 55
        ? `F — LAND ON ${body.name.toUpperCase()}`
        : `TOO FAST TO LAND ON ${body.name.toUpperCase()} — BRAKE (S)`;
    } else if (gap <= range && body.id !== 'haven' && !body.scanned) {
      state.prompt = `E — SCAN ${body.name.toUpperCase()} (${Math.round(gap)} from surface)`;
    } else if (gap <= range && body.id !== 'haven' && body.scanned && !body.visited && body.kind !== 'anomaly') {
      state.prompt = `APPROACH ${body.name.toUpperCase()} TO LAND · SITE: ${body.site.toUpperCase()}`;
    } else {
      state.prompt = '';
    }
  } else {
    state.prompt = '';
  }

  // Losing the tank far from home ends the survey.
  if (state.res.fuel <= 0 && homeGap > 120) {
    state.phase = 'stranded';
    state.audio.thrustStop();
    state.log.add('warn', 'Fuel exhausted — the Mothlight drifts, out of reach of home.', clockText(state.res));
    return;
  }

  if (checkWin(state)) {
    state.phase = 'complete';
    state.audio.complete();
    state.log.add('good', 'SURVEY COMPLETE — every site charted, and the Mothlight is home.', clockText(state.res));
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) update(dt);
  render(ctx, state, state.time);
  endFrame(input);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
