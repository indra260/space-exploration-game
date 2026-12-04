// ship.js — the survey skiff "Mothlight": thrust, drift and inertia.
// The ship never stops on its own; every burn is a decision, and every
// decision costs fuel. Autopilot can fly a plotted course, but it burns
// fuel the same way a pilot's hands would.
import { STATION } from './world.js';

export const SHIP = {
  thrustAccel: 150, // px per second squared while burning
  turnRate: 2.6, // radians per second
  brakeStrength: 0.9, // fraction of velocity kept per second while braking
  drag: 0.12, // gentle space drag so drift decays over long coasts
  maxSpeed: 300,
  radius: 14,
};

export function createShip() {
  return {
    x: STATION.x + 120,
    y: STATION.y + 60,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    braking: false,
    autopilot: null, // body the ship is flying itself toward
    docked: false,
    speed() {
      return Math.hypot(this.vx, this.vy);
    },
  };
}

function clampSpeed(ship) {
  const s = ship.speed();
  if (s > SHIP.maxSpeed) {
    ship.vx = (ship.vx / s) * SHIP.maxSpeed;
    ship.vy = (ship.vy / s) * SHIP.maxSpeed;
  }
}

function angleDifference(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// One physics step. `controls` carries the pilot's (or autopilot's) intent;
// returns how much fuel the step burned, so resources can charge for it.
export function stepShip(ship, controls, dt, world) {
  let fuelBurned = 0;
  ship.thrusting = false;
  ship.braking = false;

  if (ship.autopilot) {
    const target = ship.autopilot;
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const want = Math.atan2(dy, dx);
    const diff = angleDifference(want, ship.angle);
    const turn = Math.max(-1, Math.min(1, diff * 3));
    ship.angle += turn * SHIP.turnRate * dt;
    // Coast in when close so the ship arrives slow enough to land or dock:
    // brake from the moment the stopping distance reaches the target, not
    // from the last few pixels — braking late means blowing straight past.
    // Planets are approached to landing distance; the station to docking
    // distance, where its clamps can reach the ship.
    const arrive = target.kind === 'station' ? target.radius + 60 : target.radius + 30;
    const brakingDistance = (ship.speed() * ship.speed()) / (2 * SHIP.thrustAccel * 0.55);
    if (dist > arrive + brakingDistance && Math.abs(diff) < 0.5) {
      ship.thrusting = true;
    } else if (dist <= arrive + brakingDistance && ship.speed() > 35) {
      ship.braking = true;
    }
    // Only hand the wheel back once the ship is both close and slow; a fast
    // fly-by keeps the autopilot engaged so it turns around and tries again.
    // Slow means docking speed: under 35, so the ship can dock or land
    // straight out of the autopilot instead of sailing past the target.
    if (dist < arrive && ship.speed() < 35) {
      ship.autopilot = null;
    }
  } else {
    if (controls.left) ship.angle -= SHIP.turnRate * dt;
    if (controls.right) ship.angle += SHIP.turnRate * dt;
    if (controls.thrust) ship.thrusting = true;
    if (controls.brake) ship.braking = true;
  }

  if (ship.thrusting) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * dt;
    fuelBurned = 1.7 * dt;
  }
  if (ship.braking) {
    const keep = Math.pow(SHIP.brakeStrength, dt * 4);
    ship.vx *= keep;
    ship.vy *= keep;
  }
  // Faint drag keeps very long coasts from lasting forever.
  const dragKeep = Math.pow(1 - SHIP.drag * 0.02, dt * 60);
  ship.vx *= dragKeep;
  ship.vy *= dragKeep;
  clampSpeed(ship);

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // The Reach has an edge: bounce softly off the sector boundary.
  const m = 30;
  if (ship.x < m) { ship.x = m; ship.vx = Math.abs(ship.vx) * 0.6; }
  if (ship.x > world.width - m) { ship.x = world.width - m; ship.vx = -Math.abs(ship.vx) * 0.6; }
  if (ship.y < m) { ship.y = m; ship.vy = Math.abs(ship.vy) * 0.6; }
  if (ship.y > world.height - m) { ship.y = world.height - m; ship.vy = -Math.abs(ship.vy) * 0.6; }

  return fuelBurned;
}

// Plot a course: click a world and the skiff flies itself there.
export function setAutopilot(ship, body) {
  ship.autopilot = body;
}

export function clearAutopilot(ship) {
  ship.autopilot = null;
}

// Bring the skiff to a dead stop — used on landing and docking.
export function stopShip(ship) {
  ship.vx = 0;
  ship.vy = 0;
}
