// scan.js — scanning and discovery: what the survey is for. A scan costs
// fuel and reveals a world's site; landing collects its yield; three hidden
// artifacts change the ship itself. Discoveries feed the log and the next
// decision — an artifact found early rewrites the whole route plan.
import { ECONOMY, spendFuel, clockText } from './resources.js';
import { distanceTo } from './world.js';
import { stopShip } from './ship.js';

export const SCAN = {
  baseRange: 320, // scan reach without upgrades
  longRange: 640, // with the Long-Range Array artifact
  landGap: 26, // how close (past the surface) counts as landed
  landMaxSpeed: 55, // arrive slower than this or the landing is refused
};

// The three artifacts of the Ember Reach. Finding one upgrades the skiff.
export const ARTIFACTS = [
  {
    id: 'ion-scoop', name: 'Ion Scoop', bodyId: 'cinder',
    text: 'ARTIFACT — Ion Scoop fitted. Thrust now burns half the fuel.',
    effect: 'fuel',
  },
  {
    id: 'long-array', name: 'Long-Range Array', bodyId: 'lumen',
    text: 'ARTIFACT — Long-Range Array fitted. Scan reach doubled.',
    effect: 'scan',
  },
  {
    id: 'cargo-racks', name: 'Cargo Racks', bodyId: 'gallow',
    text: 'ARTIFACT — Cargo Racks fitted. Every haul brings in half again as much.',
    effect: 'cargo',
  },
];

export function createSurvey() {
  return {
    scannedCount: 0,
    visitedCount: 0,
    artifacts: [], // artifact ids found so far
    artifactByBody: new Map(ARTIFACTS.map((a) => [a.bodyId, a])),
  };
}

export function hasArtifact(survey, id) {
  return survey.artifacts.includes(id);
}

export function scanRange(survey) {
  return hasArtifact(survey, 'long-array') ? SCAN.longRange : SCAN.baseRange;
}

export function fuelMultiplier(survey) {
  return hasArtifact(survey, 'ion-scoop') ? 0.5 : 1;
}

export function cargoMultiplier(survey) {
  return hasArtifact(survey, 'cargo-racks') ? 1.5 : 1;
}

// Try to scan the nearest body. Returns a result the caller logs and shows.
export function tryScan(state) {
  const { ship, world, survey, res, log } = state;
  const range = scanRange(survey);
  let best = null;
  let bestD = Infinity;
  for (const b of world.bodies) {
    if (b.id === 'haven') continue;
    const d = distanceTo(ship, b) - b.radius;
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  if (!best || bestD > range) {
    log.add('info', 'Scan: nothing in range. Fly closer to a world.', clockText(res));
    return { ok: false, reason: 'out-of-range' };
  }
  if (res.fuel < ECONOMY.scanFuelCost) {
    log.add('warn', 'Scan failed: not enough fuel for the array.', clockText(res));
    return { ok: false, reason: 'no-fuel' };
  }
  spendFuel(res, ECONOMY.scanFuelCost);
  if (best.scanned) {
    log.add('info', `Scan: ${best.name} already charted — ${best.blurb}`, clockText(res));
    return { ok: true, repeat: true, body: best };
  }
  best.scanned = true;
  survey.scannedCount += 1;
  log.add('find', `DISCOVERY — ${best.site} on ${best.name}. ${best.blurb}`, clockText(res));
  return { ok: true, body: best };
}

// Try to land on (or dock with) the nearest body. Slow approach required.
export function tryLand(state) {
  const { ship, world, survey, res, log } = state;
  let best = null;
  let bestD = Infinity;
  for (const b of world.bodies) {
    const d = distanceTo(ship, b) - b.radius;
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  if (!best || bestD > SCAN.landGap) {
    log.add('info', 'Land: too far from any surface. Ease in closer.', clockText(res));
    return { ok: false, reason: 'too-far' };
  }
  if (ship.speed() > SCAN.landMaxSpeed) {
    log.add('warn', `Land refused on ${best.name}: approach too fast — brake first (S).`, clockText(res));
    return { ok: false, reason: 'too-fast' };
  }

  // Docking at home: ease in and the station crew takes over — the main
  // loop sells the cargo and refuels the tank on the next frame.
  if (best.id === 'haven') {
    stopShip(ship);
    return { ok: true, docked: true, body: best };
  }

  // Anomalies cannot be landed on — only scanned.
  if (best.kind === 'anomaly') {
    log.add('info', `${best.name} cannot be landed on — scan it from a distance.`, clockText(res));
    return { ok: false, reason: 'anomaly' };
  }

  const firstVisit = !best.visited;
  best.visited = true;
  if (firstVisit) survey.visitedCount += 1;
  const haul = Math.round(best.yield * cargoMultiplier(survey));
  if (best.resource === 'relic') {
    res.relics += haul;
  } else {
    res.materials += haul;
  }

  // An artifact sleeps on three worlds; landing there wakes it.
  const artifact = survey.artifactByBody.get(best.id);
  let artifactText = null;
  if (artifact && !hasArtifact(survey, artifact.id)) {
    survey.artifacts.push(artifact.id);
    artifactText = artifact.text;
    log.add('artifact', artifactText, clockText(res));
  }
  log.add(
    'good',
    `LANDED — ${best.name}: +${haul} ${best.resource}. ${firstVisit ? 'First boots on this ground.' : 'Known ground, fresh haul.'}`,
    clockText(res),
  );
  stopShip(ship);
  return { ok: true, body: best, haul, artifact: artifactText };
}
