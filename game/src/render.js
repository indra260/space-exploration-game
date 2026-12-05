// render.js — everything the eye sees: the star map, the worlds, the skiff,
// the HUD with resource numbers and the discovery log. All canvas 2D, all
// drawn from the game state — no images, no fonts from the network.
import { LOG_KINDS } from './log.js';
import { clockText } from './resources.js';
import { scanRange } from './scan.js';
import { hashString } from './random.js';

const W = 1280;
const H = 720;
const HUD_H = 64;
const LOG_W = 330;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawNebulas(ctx, world, cam) {
  // Seeded colour clouds behind everything else: they fill the black
  // between worlds so a screenshot never reads as empty space.
  for (const n of world.nebulas ?? []) {
    const x = n.x - cam.x;
    const y = n.y - cam.y;
    if (x < -n.r || x > W + n.r || y < -n.r || y > H + n.r) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, n.r);
    g.addColorStop(0, hexA(n.color, n.alpha));
    g.addColorStop(1, hexA(n.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// '#rrggbb' + alpha -> 'rgba(r,g,b,a)'.
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function drawStars(ctx, world, cam, time) {
  for (const s of world.stars) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    if (x < -4 || x > W + 4 || y < -4 || y > H + 4) continue;
    const twinkle = 0.55 + 0.45 * Math.sin(time * 1.6 + s.tw);
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = s.warm ? '#ffd9a0' : '#dfe9ff';
    ctx.beginPath();
    ctx.arc(x, y, s.r, 0, Math.PI * 2);
    ctx.fill();
    // The brightest stars get a small cross flare so the sky has anchors.
    if (s.r > 1.9) {
      ctx.strokeStyle = s.warm ? '#ffd9a0' : '#dfe9ff';
      ctx.lineWidth = 1;
      const L = s.r * 3.2;
      ctx.beginPath();
      ctx.moveTo(x - L, y);
      ctx.lineTo(x + L, y);
      ctx.moveTo(x, y - L);
      ctx.lineTo(x, y + L);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawDust(ctx, world, cam, time) {
  for (const d of world.dust) {
    const x = d.x + Math.sin(time * 0.1 + d.phase) * d.drift - cam.x;
    const y = d.y + Math.cos(time * 0.08 + d.phase) * d.drift - cam.y;
    if (x < -8 || x > W + 8 || y < -8 || y > H + 8) continue;
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#7fa8e8';
    ctx.beginPath();
    ctx.arc(x, y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// A planet with a face of its own: seeded craters, seas and bands.
function drawBody(ctx, b, cam, time) {
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  const r = b.radius;
  if (x < -r - 80 || x > W + r + 80 || y < -r - 80 || y > H + r + 80) return;

  // Glow halo.
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1);
  glow.addColorStop(0, b.glow + '55');
  glow.addColorStop(1, b.glow + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Body.
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  grad.addColorStop(0, b.color);
  grad.addColorStop(1, shade(b.color, -0.45));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // Seeded surface detail: craters and bands, stable per body.
  const seed = hashString(b.id);
  const detail = mulberry(seed);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 7; i++) {
    const a = detail() * Math.PI * 2;
    const d = detail() * r * 0.75;
    const cr = r * (0.08 + detail() * 0.14);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  if (b.sea) {
    ctx.fillStyle = b.sea + 'aa';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.15, y + r * 0.3, r * 0.75, r * 0.32, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.35, r * 0.5, r * 0.22, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (b.kind === 'planet') {
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = 0; i < 3; i++) {
      const yy = y - r * 0.6 + i * r * 0.55;
      ctx.beginPath();
      ctx.ellipse(x, yy, r * 0.95, r * 0.10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Anomaly shimmer.
  if (b.kind === 'anomaly') {
    ctx.strokeStyle = b.color;
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(time * 2.4);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r + 8 + Math.sin(time * 2.4) * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Ring for the reef world and the station's docking ring.
  if (b.id === 'lumen') {
    ctx.strokeStyle = 'rgba(127,224,212,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.5, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Every planet gets a moon on a faint orbit ring: a second landmark in
  // the frame and a reason for the eye to linger near the world. The moon's
  // slot is seeded from the body's id, so it never jumps between runs; it
  // only drifts slowly with time, like the station ring.
  if (b.kind === 'planet') {
    const mseed = mulberry(hashString(b.id + '-moon'));
    const orbitR = r * 1.55;
    const moonAngle = mseed() * Math.PI * 2 + time * 0.05;
    const moonR = Math.max(4, r * 0.13);
    ctx.strokeStyle = 'rgba(160,180,230,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y, orbitR, orbitR * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
    const mx = x + Math.cos(moonAngle) * orbitR;
    const my = y + Math.sin(moonAngle) * orbitR * 0.92;
    ctx.fillStyle = shade(b.color, 0.35);
    ctx.beginPath();
    ctx.arc(mx, my, moonR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(mx - moonR * 0.25, my - moonR * 0.25, moonR * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Label: name above, state below — only when the body itself is on
  // screen, so a half-clipped world at the edge never spills text over the HUD.
  const onScreen = x > 0 && x < W && y > 0 && y < H;
  if (onScreen) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(b.name.toUpperCase(), x, y - r - 14);
    ctx.font = '12px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = b.scanned ? '#7fe08a' : '#9fb4e8';
    const state = b.id === 'haven'
      ? 'HOME — dock to refuel & sell'
      : b.scanned
        ? (b.visited ? 'CHARTED · VISITED' : `CHARTED — ${b.site}`)
        : 'UNCHARTED — scan me';
    ctx.fillText(state, x, y + r + 18);
    if (b.scanned && b.kind !== 'station' && !b.visited) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`SITE: ${b.site}`, x, y + r + 34);
    }
  }
}

function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Darken a #rrggbb colour by a fraction.
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * (1 + f))));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * (1 + f))));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * (1 + f))));
  return `rgb(${r},${g},${b})`;
}

function drawStation(ctx, b, cam, time) {
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  const r = b.radius;
  if (x < -r - 80 || x > W + r + 80 || y < -r - 80 || y > H + r + 80) return;
  const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2);
  glow.addColorStop(0, '#ff9f1c44');
  glow.addColorStop(1, '#ff9f1c00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2, 0, Math.PI * 2);
  ctx.fill();
  // Docking ring, slowly turning.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.25);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Hub.
  const grad = ctx.createRadialGradient(x - 10, y - 12, 4, x, y, r * 0.62);
  grad.addColorStop(0, '#fff3d6');
  grad.addColorStop(1, '#c98f1b');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a5a10';
  ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HAVEN', x, y + 5);
  // Labels only when the station itself is on screen.
  if (x > 0 && x < W && y > 0 && y < H) {
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('HAVEN STATION', x, y - r - 14);
    ctx.font = '12px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('HOME — dock to refuel & sell', x, y + r + 18);
  }
}

function drawRocks(ctx, world, cam) {
  ctx.fillStyle = '#8d8578';
  for (const rock of world.rocks) {
    const x = rock.x - cam.x;
    const y = rock.y - cam.y;
    if (x < -24 || x > W + 24 || y < -24 || y > H + 24) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rock.angle);
    ctx.beginPath();
    ctx.moveTo(-rock.r, -rock.r * 0.5);
    ctx.lineTo(0, -rock.r);
    ctx.lineTo(rock.r, -rock.r * 0.4);
    ctx.lineTo(rock.r * 0.7, rock.r * 0.7);
    ctx.lineTo(-rock.r * 0.6, rock.r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawShip(ctx, ship, cam, time) {
  const x = ship.x - cam.x;
  const y = ship.y - cam.y;
  // Soft engine glow so the skiff reads at a glance, even on black.
  const shipGlow = ctx.createRadialGradient(x, y, 4, x, y, 46);
  shipGlow.addColorStop(0, 'rgba(120,180,255,0.28)');
  shipGlow.addColorStop(1, 'rgba(120,180,255,0)');
  ctx.fillStyle = shipGlow;
  ctx.beginPath();
  ctx.arc(x, y, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ship.angle + Math.PI / 2);
  ctx.scale(1.35, 1.35); // the skiff was a 25 px speck; make it findable
  // Thruster flame.
  if (ship.thrusting) {
    const flick = 14 + Math.sin(time * 42) * 5 + Math.random() * 3;
    const flame = ctx.createLinearGradient(0, 10, 0, 10 + flick + 14);
    flame.addColorStop(0, '#ffe08a');
    flame.addColorStop(0.5, '#ff7a1a');
    flame.addColorStop(1, 'rgba(255,60,10,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-6, 10);
    ctx.lineTo(0, 10 + flick + 12);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a dart the eye can find at a glance.
  ctx.fillStyle = '#e8eefc';
  ctx.strokeStyle = '#3a5a9e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(11, 10);
  ctx.lineTo(4, 6);
  ctx.lineTo(-4, 6);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Canopy + stripe.
  ctx.fillStyle = '#59b7ff';
  ctx.beginPath();
  ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff5a3c';
  ctx.fillRect(-11, 4, 22, 3);
  ctx.restore();

  // Scan ring while in range of something unscanned.
  if (ship.scanPulse && ship.scanPulse > 0) {
    ctx.strokeStyle = `rgba(127,224,212,${Math.min(1, ship.scanPulse)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 60 + (1 - ship.scanPulse) * 120, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Autopilot course line.
  if (ship.autopilot) {
    const tx = ship.autopilot.x - cam.x;
    const ty = ship.autopilot.y - cam.y;
    ctx.strokeStyle = 'rgba(255,209,102,0.65)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`AUTO → ${ship.autopilot.name.toUpperCase()}`, x + 18, y - 18);
  }
}

function drawHud(ctx, state) {
  const { res, survey, world } = state;
  ctx.fillStyle = 'rgba(4,8,20,0.82)';
  ctx.fillRect(0, 0, W, HUD_H);
  ctx.strokeStyle = 'rgba(140,170,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, HUD_H + 0.5);
  ctx.lineTo(W, HUD_H + 0.5);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('EMBER REACH', 16, 28);
  ctx.font = '11px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#9fb4e8';
  ctx.fillText('SURVEY OF THE EMBER REACH · SKIFF “MOTHLIGHT”', 16, 48);

  const stats = [
    { label: 'FUEL', value: `${Math.ceil(res.fuel)}`, unit: '/100', color: res.fuel < 25 ? '#ff8a7a' : '#7fe08a' },
    { label: 'CARGO', value: `${res.materials}`, unit: ' units', color: '#e8eefc' },
    { label: 'RELICS', value: `${res.relics}`, unit: '', color: '#e0aaff' },
    { label: 'CREDITS', value: `${Math.floor(res.credits)}`, unit: ' cr', color: '#ffd166' },
    { label: 'HULL', value: `${Math.ceil(res.hull)}`, unit: '%', color: res.hull < 35 ? '#ff8a7a' : '#7fe08a' },
    { label: 'TIME', value: clockText(res), unit: '', color: '#e8eefc' },
    { label: 'SURVEY', value: `${survey.scannedCount}/10`, unit: ' sites', color: '#7fe0d4' },
  ];
  let x = 330;
  for (const s of stats) {
    ctx.font = 'bold 10px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#9fb4e8';
    ctx.fillText(s.label, x, 22);
    ctx.font = 'bold 19px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = s.color;
    ctx.fillText(s.value + s.unit, x, 46);
    x += s.label === 'TIME' ? 150 : s.label === 'SURVEY' ? 110 : 96;
  }

  // Fuel bar under the HUD.
  const barW = 210;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, 330, 54, barW, 6, 3);
  ctx.fill();
  ctx.fillStyle = res.fuel < 25 ? '#ff5a3c' : '#7fe08a';
  roundRect(ctx, 330, 54, barW * Math.max(0, res.fuel / 100), 6, 3);
  ctx.fill();

  // Artifact pips, on a dark plate so a drifting rock can never sit
  // behind the text and muddy it (the R1 scan shot had exactly that).
  ctx.fillStyle = 'rgba(4,8,20,0.78)';
  roundRect(ctx, 8, HUD_H + 8, 132, 26, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(224,170,255,0.35)';
  ctx.stroke();
  ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#e0aaff';
  ctx.fillText(`ARTIFACTS ${survey.artifacts.length}/3`, 16, HUD_H + 25);
}

function drawLog(ctx, state) {
  const { log } = state;
  const x = W - LOG_W - 12;
  const y = HUD_H + 12;
  const h = 300;
  ctx.fillStyle = 'rgba(4,8,20,0.78)';
  roundRect(ctx, x, y, LOG_W, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,170,255,0.3)';
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('DISCOVERY LOG', x + 12, y + 20);
  ctx.strokeStyle = 'rgba(255,209,102,0.4)';
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 27);
  ctx.lineTo(x + LOG_W - 12, y + 27);
  ctx.stroke();

  // Each entry is a block: a small timestamp line, then up to two text
  // lines on a 15 px leading with a gap before the next entry, so lines
  // from neighbouring entries can never touch.
  let ly = y + 48;
  for (const entry of log.entries) {
    if (ly > y + h - 40) break;
    ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#7c8db5';
    ctx.fillText(entry.at, x + 12, ly);
    ctx.font = '12px "Segoe UI", Arial, sans-serif';
    const color = LOG_KINDS[entry.kind] || '#e8eefc';
    ctx.fillStyle = color;
    const wrapped = wrapText(ctx, entry.text, LOG_W - 24, x + 12);
    const lines = wrapped.slice(0, 2);
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], x + 12, ly + 15 + i * 15);
    }
    ly += 15 + lines.length * 15 + 9;
  }
  if (log.entries.length === 0) {
    ctx.font = '12px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#7c8db5';
    ctx.fillText('No discoveries yet. Fly out and scan.', x + 12, y + 48);
  }
}

function wrapText(ctx, text, maxWidth, startX) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawHints(ctx, state) {
  const { ship, world, prompt } = state;
  ctx.textAlign = 'left';
  ctx.font = '13px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = 'rgba(232,238,252,0.85)';
  const speed = Math.round(ship.speed());
  ctx.fillText(`SPEED ${speed}  ·  W thrust · A/D steer · S brake · E scan · F land · P pause · click a world to fly there · M sound`, 16, H - 14);
  if (prompt) {
    // The prompt lives near the bottom, clear of the HUD and of any planet
    // label: a centred line at the top kept colliding with world names.
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'center';
    ctx.fillText(prompt, W / 2, H - 64);
    ctx.textAlign = 'left';
  }
  // Low-fuel warning.
  if (state.res.fuel < 25 && state.phase === 'playing') {
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ff8a7a';
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL — return to Haven Station or you will drift forever', W / 2, H - 40);
    ctx.textAlign = 'left';
  }
}

function drawMinimap(ctx, state) {
  const { world, ship } = state;
  const mw = 220;
  const mh = 150;
  const x = W - mw - 12;
  const y = H - mh - 12;
  const sx = mw / world.width;
  const sy = mh / world.height;
  ctx.fillStyle = 'rgba(4,8,20,0.78)';
  roundRect(ctx, x, y, mw, mh, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,170,255,0.3)';
  ctx.stroke();
  ctx.font = 'bold 10px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#9fb4e8';
  ctx.fillText('SECTOR MAP', x + 8, y + 14);
  for (const b of world.bodies) {
    ctx.fillStyle = b.scanned || b.id === 'haven' ? b.color : '#7d8fb8';
    ctx.beginPath();
    ctx.arc(x + b.x * sx, y + b.y * sy, b.id === 'haven' ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + ship.x * sx, y + ship.y * sy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + ship.x * sx, y + ship.y * sy, 7, 0, Math.PI * 2);
  ctx.stroke();
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(3,5,14,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px "Segoe UI", Arial, sans-serif';
  ctx.fillText('EMBER REACH', W / 2, 210);
  ctx.fillStyle = '#7fe0d4';
  ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText('A STARLIGHT SURVEY', W / 2, 248);
  ctx.fillStyle = '#e8eefc';
  ctx.font = '17px "Segoe UI", Arial, sans-serif';
  const lines = [
    'Ten uncharted worlds wait in the Ember Reach. You are the survey skiff Mothlight,',
    'one pilot, one tank of fuel, twelve sols to chart them all.',
    '',
    'Thrust, drift, scan, land. Sell what you haul at Haven Station.',
    'Find the three lost artifacts — they change what your ship can do.',
    'Chart every site and come home before the fuel runs out.',
  ];
  let y = 300;
  for (const line of lines) {
    ctx.fillText(line, W / 2, y);
    y += 26;
  }
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Press ENTER or click to launch', W / 2, 500);
  ctx.fillStyle = '#9fb4e8';
  ctx.font = '14px "Segoe UI", Arial, sans-serif';
  ctx.fillText('W thrust · A/D steer · S brake · E scan · F land · click a world to autopilot · M sound', W / 2, 536);
  ctx.textAlign = 'left';
}

function drawEnd(ctx, state) {
  const won = state.phase === 'complete';
  ctx.fillStyle = won ? 'rgba(6,20,12,0.78)' : 'rgba(24,6,6,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7fe08a' : '#ff8a7a';
  ctx.font = 'bold 52px "Segoe UI", Arial, sans-serif';
  ctx.fillText(won ? 'SURVEY COMPLETE' : 'ADRIFT IN THE REACH', W / 2, 220);
  ctx.fillStyle = '#e8eefc';
  ctx.font = '18px "Segoe UI", Arial, sans-serif';
  const lines = won
    ? [
        'Every site charted. Every artifact home. The Ember Reach is on the maps now,',
        'and the Survey Guild is already arguing over who gets to name the next sector.',
        '',
        `Sites charted ${state.survey.scannedCount}/10 · Worlds landed ${state.survey.visitedCount} · Artifacts ${state.survey.artifacts.length}/3`,
        `Credits earned ${Math.floor(state.res.credits)} · Finished ${clockText(state.res)}`,
      ]
    : [
        state.res.fuel <= 0
          ? 'The tank is dry and Haven is a long, cold coast away. The Mothlight drifts on,'
          : 'The hull gave out among the rocks. The Mothlight will not fly again.',
        'but every survey teaches the next pilot something. The Reach is still out there.',
        '',
        `Sites charted ${state.survey.scannedCount}/10 · Artifacts ${state.survey.artifacts.length}/3 · ${clockText(state.res)}`,
      ];
  let y = 280;
  for (const line of lines) {
    ctx.fillText(line, W / 2, y);
    y += 28;
  }
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Press R to fly again', W / 2, 480);
  ctx.textAlign = 'left';
}

// The camera keeps the ship centred, clamped to the sector.
export function cameraFor(ship) {
  return {
    x: Math.max(0, Math.min(4200 - W, ship.x - W / 2)),
    y: Math.max(0, Math.min(3000 - H, ship.y - H / 2)),
  };
}

export function render(ctx, state, time) {
  const { world, ship } = state;
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, W, H);
  const cam = cameraFor(ship);
  drawNebulas(ctx, world, cam);
  drawStars(ctx, world, cam, time);
  drawDust(ctx, world, cam, time);
  for (const b of world.bodies) {
    if (b.id === 'haven') drawStation(ctx, b, cam, time);
    else drawBody(ctx, b, cam, time);
  }
  drawRocks(ctx, world, cam);
  drawShip(ctx, ship, cam, time);
  drawHud(ctx, state);
  drawLog(ctx, state);
  drawMinimap(ctx, state);
  drawHints(ctx, state);
  if (state.paused) {
    ctx.fillStyle = 'rgba(3,5,14,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
    ctx.fillText('PAUSED', W / 2, H / 2 - 8);
    ctx.fillStyle = '#e8eefc';
    ctx.font = '16px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Press P to resume the survey', W / 2, H / 2 + 28);
    ctx.textAlign = 'left';
  }
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'complete' || state.phase === 'stranded') drawEnd(ctx, state);
}
