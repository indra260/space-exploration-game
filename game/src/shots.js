// shots.js — deterministic screenshot scenes. `?shot=<name>&seed=<n>` puts the
// game into a fixed, lively state before the first frame: the ship mid-flight
// near a world, a scan landing, a discovery already in the log. Screenshots
// taken this way are reproducible renders of the real game code.
import { bodyById } from './world.js';
import { clockText } from './resources.js';

// Each shot is a small staging function: it moves the ship, sets resources
// and writes log entries, then the normal renderer draws the frame.
export const SHOTS = {
  // Cover: the skiff coasting past Vireo Prime with a full log and HUD.
  // Staged so Lumen Reef is also in frame at the left edge — one shot,
  // two named worlds, so the sector reads as a place, not one planet in
  // a void. (Ship at 1360,1150: frame spans x 720–2000, y 790–1510;
  // Vireo 1450,980 and Lumen 800,1250 both fully inside, labels clear.)
  cover(state) {
    const vireo = bodyById(state.world, 'vireo');
    const kestrel = bodyById(state.world, 'kestrel');
    state.ship.x = vireo.x - 90;
    state.ship.y = vireo.y + 170;
    state.ship.vx = -28;
    state.ship.vy = -12;
    state.ship.angle = Math.atan2(vireo.y - state.ship.y, vireo.x - state.ship.x);
    state.ship.thrusting = true;
    state.ship.autopilot = vireo; // course line shows the route being flown
    state.res.fuel = 78;
    state.res.materials = 14;
    state.res.credits = 132;
    state.res.minutes = 11 * 60 + 40;
    state.res.day = 2;
    vireo.scanned = true;
    kestrel.scanned = true;
    state.survey.scannedCount = 2;
    state.log.add('find', 'DISCOVERY — The Whispering Canopy on Vireo Prime. Lush tide-locked world. Spore forests glow at dusk.', clockText(state.res));
    state.log.add('good', 'LANDED — Vireo Prime: +6 biomass. First boots on this ground.', clockText(state.res));
    state.log.add('find', "DISCOVERY — The Sunken Freighter on Kestrel's Rest. Dune seas and buried wreck-fields.", clockText(state.res));
    state.log.add('info', "Scan: Kestrel's Rest already charted — plotting course to Ashen Maw.", clockText(state.res));
    state.prompt = 'APPROACH VIREO PRIME TO LAND · SITE: THE WHISPERING CANOPY';
  },

  // A scan about to fire at the crystal reefs of Lumen Reef: the array is
  // charged, the reef is still uncharted, and the prompt says what to do.
  // Staging keeps Vireo Prime out of frame: pulling it into the top edge
  // made its labels spill over the discovery-log panel (verified in the
  // first re-shoot), which reads worse than one clean world per shot.
  scan(state) {
    const lumen = bodyById(state.world, 'lumen');
    const vireo = bodyById(state.world, 'vireo');
    const kestrel = bodyById(state.world, 'kestrel');
    const cinder = bodyById(state.world, 'cinder');
    state.ship.x = lumen.x + 220;
    state.ship.y = lumen.y + 130;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = Math.atan2(lumen.y - state.ship.y, lumen.x - state.ship.x);
    state.ship.scanPulse = 0.85;
    state.res.fuel = 64;
    state.res.materials = 9;
    state.res.credits = 87;
    state.res.minutes = 15 * 60 + 5;
    state.res.day = 3;
    vireo.scanned = true;
    kestrel.scanned = true;
    cinder.scanned = true;
    state.survey.scannedCount = 3;
    state.survey.artifacts.push('ion-scoop');
    state.log.add('find', 'DISCOVERY — The Whispering Canopy on Vireo Prime. Lush tide-locked world. Spore forests glow at dusk.', clockText(state.res));
    state.log.add('good', "LANDED — Kestrel's Rest: +7 ore. First boots on this ground.", clockText(state.res));
    state.log.add('artifact', 'ARTIFACT — Ion Scoop fitted. Thrust now burns half the fuel.', clockText(state.res));
    state.log.add('info', 'Closing on Lumen Reef — crystal signatures off the scale. Array charged.', clockText(state.res));
    state.prompt = 'E — SCAN LUMEN REEF';
  },

  // The end of a good run: docked at Haven with a full hold and the log full.
  home(state) {
    const haven = bodyById(state.world, 'haven');
    state.ship.x = haven.x + 150;
    state.ship.y = haven.y - 40;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = -Math.PI / 2;
    state.res.fuel = 96;
    state.res.materials = 0;
    state.res.relics = 1;
    state.res.credits = 486;
    state.res.minutes = 19 * 60 + 20;
    state.res.day = 6;
    for (const id of ['vireo', 'kestrel', 'ashen', 'thalassa', 'cinder', 'lumen']) {
      const b = bodyById(state.world, id);
      if (b) b.scanned = true;
    }
    state.survey.scannedCount = 6;
    state.survey.visitedCount = 5;
    state.survey.artifacts.push('ion-scoop', 'cargo-racks');
    state.log.add('good', 'DOCKED — Haven Station: sold 31 units for 214 credits. Tank topped up.', clockText(state.res));
    state.log.add('artifact', 'ARTIFACT — Ion Scoop fitted. Thrust now burns half the fuel.', clockText(state.res));
    state.log.add('artifact', 'ARTIFACT — Cargo Racks fitted. Every haul brings in half again as much.', clockText(state.res));
    state.log.add('find', 'DISCOVERY — The Obsidian Vent on Ashen Maw. A volcanic throat that never closes.', clockText(state.res));
    state.prompt = 'DOCKED AT HAVEN — CARGO SOLD · TANK FULL';
  },
};

export function applyShot(state, name) {
  const shot = SHOTS[name];
  if (!shot) return false;
  state.phase = 'playing';
  shot(state);
  return true;
}
