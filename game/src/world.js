// world.js — the Ember Reach star map: a seeded, hand-named sector of space.
// Planets and sites are original inventions with their own colours, resources
// and stories. Positions are seeded so the map is identical every run.
// Nebula clouds (added in the R2 polish) ride a separate seeded stream so
// the original star/dust/rock layout never shifts.
import { makeRng, seedFromText } from './random.js';

export const WORLD_WIDTH = 4200;
export const WORLD_HEIGHT = 3000;

// The home station, where the survey starts and ends.
export const STATION = {
  id: 'haven',
  name: 'Haven Station',
  kind: 'station',
  x: 2100,
  y: 1500,
  radius: 46,
  color: '#ffd166',
  glow: '#ff9f1c',
  blurb: 'Home port. Refuel and sell ore here.',
};

// Every world worth reaching, with what a surveyor finds there.
const WORLD_DEFS = [
  {
    id: 'vireo', name: 'Vireo Prime', kind: 'planet', x: 1450, y: 980,
    radius: 74, color: '#4ecb71', glow: '#2a7d46', sea: '#1d5c8a',
    resource: 'biomass', yield: 6, blurb: 'Lush tide-locked world. Spore forests glow at dusk.',
    site: 'The Whispering Canopy',
  },
  {
    id: 'kestrel', name: "Kestrel's Rest", kind: 'planet', x: 2950, y: 830,
    radius: 62, color: '#e0a458', glow: '#8a5a1d', sea: null,
    resource: 'ore', yield: 7, blurb: 'Dune seas and buried wreck-fields from the first wave.',
    site: 'The Sunken Freighter',
  },
  {
    id: 'ashen', name: 'Ashen Maw', kind: 'planet', x: 3300, y: 1900,
    radius: 68, color: '#e4572e', glow: '#7d1f0e', sea: '#ff7a1a',
    resource: 'ore', yield: 8, blurb: 'A volcanic throat that never quite closes.',
    site: 'The Obsidian Vent',
  },
  {
    id: 'thalassa', name: 'Thalassa Deep', kind: 'planet', x: 1150, y: 2050,
    radius: 82, color: '#2e86e4', glow: '#123a6b', sea: '#7cc4ff',
    resource: 'biomass', yield: 6, blurb: 'One ocean, no shore. Something sings below the ice shelf.',
    site: 'The Singing Shelf',
  },
  {
    id: 'cinder', name: 'Cinder Hollow', kind: 'asteroid', x: 2650, y: 2350,
    radius: 40, color: '#9a8c7a', glow: '#5c5145', sea: null,
    resource: 'ore', yield: 9, blurb: 'A hollowed rock, mined out and left humming.',
    site: 'The Hollow Choir',
  },
  {
    id: 'lumen', name: 'Lumen Reef', kind: 'planet', x: 800, y: 1250,
    radius: 56, color: '#7fe0d4', glow: '#1f7a6e', sea: null,
    resource: 'crystal', yield: 5, blurb: 'Crystal reefs that catch starlight and throw it back.',
    site: 'The Prism Garden',
  },
  {
    id: 'frostbite', name: 'Frostbite Spur', kind: 'planet', x: 3550, y: 1150,
    radius: 58, color: '#cfe8ff', glow: '#5a7d9e', sea: '#eaf6ff',
    resource: 'crystal', yield: 5, blurb: 'Glacier spires over a frozen methane sea.',
    site: 'The Frozen Bell',
  },
  {
    id: 'gallow', name: 'Gallowglass', kind: 'planet', x: 1750, y: 2550,
    radius: 66, color: '#b48ae0', glow: '#4e2a7d', sea: null,
    resource: 'relic', yield: 4, blurb: 'Ruined arches of a people who charted this reach first.',
    site: 'The First Arch',
  },
];

// Deep-space anomalies: no landing, but a scan here changes the mission.
const ANOMALY_DEFS = [
  {
    id: 'signal', name: 'The Wandering Signal', kind: 'anomaly', x: 2450, y: 550,
    radius: 30, color: '#e0aaff', glow: '#7b2fbe', sea: null,
    resource: 'signal', yield: 0, blurb: 'A beacon that moves when unobserved. It is counting down.',
    site: 'The Wandering Signal',
  },
  {
    id: 'ark', name: 'Derelict Ark', kind: 'anomaly', x: 950, y: 2650,
    radius: 34, color: '#8fa3d9', glow: '#3a4a7d', sea: null,
    resource: 'relic', yield: 0, blurb: 'A colony ship, dark for a century, doors open.',
    site: 'The Derelict Ark',
  },
];

export function createWorld(seed = 7) {
  const rng = makeRng(seed);
  const bodies = [STATION];
  for (const def of WORLD_DEFS) bodies.push({ ...def, scanned: false, visited: false });
  for (const def of ANOMALY_DEFS) bodies.push({ ...def, scanned: false, visited: false });

  // Decorative stars and drifting dust, seeded for a stable sky.
  const stars = [];
  for (let i = 0; i < 520; i++) {
    stars.push({
      x: rng.range(0, WORLD_WIDTH),
      y: rng.range(0, WORLD_HEIGHT),
      r: rng.range(0.6, 2.2),
      tw: rng.range(0, Math.PI * 2),
      warm: rng.chance(0.3),
    });
  }
  const dust = [];
  for (let i = 0; i < 90; i++) {
    dust.push({
      x: rng.range(0, WORLD_WIDTH),
      y: rng.range(0, WORLD_HEIGHT),
      r: rng.range(2, 6),
      drift: rng.range(2, 9),
      phase: rng.range(0, Math.PI * 2),
    });
  }
  // Small rocks that drift between worlds and can dent the hull. They spawn
  // clear of every body so a new pilot is never hit before launching.
  const rocks = [];
  for (let i = 0; i < 26; i++) {
    let x = 0;
    let y = 0;
    let clear = false;
    for (let tries = 0; tries < 12 && !clear; tries++) {
      x = rng.range(200, WORLD_WIDTH - 200);
      y = rng.range(200, WORLD_HEIGHT - 200);
      clear = bodies.every((b) => Math.hypot(x - b.x, y - b.y) > b.radius + 120);
    }
    rocks.push({
      x,
      y,
      r: rng.range(6, 16),
      vx: rng.range(-8, 8),
      vy: rng.range(-8, 8),
      spin: rng.range(-0.4, 0.4),
      angle: rng.range(0, Math.PI * 2),
      seed: seedFromText(`rock-${i}`),
    });
  }

  // Nebula clouds: big, soft colour fields that give the black between
  // worlds some depth. They use their OWN seeded stream, drawn after the
  // rocks, so the star/dust/rock sequence above — and therefore gameplay —
  // is byte-identical to before. Render-only decoration.
  const nebRng = makeRng(seed * 7919 + 101);
  const nebColors = ['#1d3a6b', '#3a1d5c', '#5c1d2e', '#1d5c46', '#6b4a1d', '#243a5c'];
  const nebulas = [];
  for (let i = 0; i < 16; i++) {
    nebulas.push({
      x: nebRng.range(0, WORLD_WIDTH),
      y: nebRng.range(0, WORLD_HEIGHT),
      r: nebRng.range(220, 480),
      color: nebRng.pick(nebColors),
      alpha: nebRng.range(0.10, 0.17),
    });
  }

  return { seed, bodies, stars, dust, rocks, nebulas, width: WORLD_WIDTH, height: WORLD_HEIGHT };
}

// Worlds that count toward the survey: every planet, asteroid and anomaly
// except home station. Scanning one is a discovery; landing is a visit.
export function surveyTargets(world) {
  return world.bodies.filter((b) => b.id !== STATION.id);
}

export function bodyById(world, id) {
  return world.bodies.find((b) => b.id === id) ?? null;
}

export function distanceTo(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

// Nearest body to a point, with its distance — used for scan/land prompts.
export function nearestBody(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of world.bodies) {
    const d = distanceTo({ x, y }, b) - b.radius;
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return { body: best, gap: bestD };
}
