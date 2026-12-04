// resources.js — fuel, time, cargo and credits: the costs that make every
// route a decision. Fuel is spent by thrusting and scanning; time always
// runs; ore and crystal sell at Haven Station; relics are worth more than
// either. Running dry far from home is how surveys end.
export const ECONOMY = {
  fuelCapacity: 100,
  fuelStart: 100,
  refuelPricePerUnit: 0.4, // credits per unit of fuel at Haven Station
  scanFuelCost: 2,
  landFuelCost: 0,
  orePrice: 6,
  biomassPrice: 5,
  crystalPrice: 9,
  relicPrice: 25,
  signalPrice: 0, // the signal pays in knowledge, not credits
  hullMax: 100,
  rockDamage: 9,
  missionDays: 12, // the survey window: SOL 1 to SOL 12
  minutesPerRealSecond: 6, // mission clock runs faster than real time
};

export function createResources() {
  return {
    fuel: ECONOMY.fuelStart,
    materials: 0, // ore + biomass + crystal carried, sold at the station
    relics: 0, // artifacts and relic finds, kept as trophies and score
    credits: 40, // starting grant from the Survey Guild
    hull: ECONOMY.hullMax,
    minutes: 8 * 60, // mission clock starts SOL 1, 08:00
    day: 1,
  };
}

// "SOL 3, 14:25" — the clock the log and the HUD both read.
export function clockText(res) {
  const h = Math.floor(res.minutes / 60) % 24;
  const m = Math.floor(res.minutes % 60);
  return `SOL ${res.day}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function tickClock(res, dt) {
  res.minutes += ECONOMY.minutesPerRealSecond * dt;
  if (res.minutes >= 24 * 60) {
    res.minutes -= 24 * 60;
    res.day += 1;
  }
}

export function priceOf(resource) {
  if (resource === 'ore') return ECONOMY.orePrice;
  if (resource === 'biomass') return ECONOMY.biomassPrice;
  if (resource === 'crystal') return ECONOMY.crystalPrice;
  if (resource === 'relic') return ECONOMY.relicPrice;
  return 0;
}

// Sell everything in the hold at Haven Station. Ore, biomass and crystal go
// at a flat bulk rate; relics are priced individually. Returns credits earned.
export function sellCargo(res) {
  const earned = res.materials * 6 + res.relics * ECONOMY.relicPrice;
  res.credits += earned;
  res.materials = 0;
  res.relics = 0;
  return earned;
}

// Top the tank up at the station. Returns { bought, cost }.
export function refuel(res) {
  const room = ECONOMY.fuelCapacity - res.fuel;
  const affordable = Math.floor(res.credits / ECONOMY.refuelPricePerUnit);
  const bought = Math.min(room, affordable);
  const cost = Math.round(bought * ECONOMY.refuelPricePerUnit * 100) / 100;
  res.fuel += bought;
  res.credits = Math.round((res.credits - cost) * 100) / 100;
  return { bought, cost };
}

export function spendFuel(res, amount) {
  res.fuel = Math.max(0, res.fuel - amount);
  return res.fuel > 0;
}

export function damageHull(res, amount) {
  res.hull = Math.max(0, res.hull - amount);
  return res.hull > 0;
}

export function missionOver(res) {
  return res.day > ECONOMY.missionDays;
}

// Fuel as a 0–1 fraction, for bars and warnings.
export function fuelFraction(res) {
  return Math.max(0, Math.min(1, res.fuel / ECONOMY.fuelCapacity));
}
