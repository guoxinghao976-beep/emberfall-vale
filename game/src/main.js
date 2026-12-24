// Emberfall Vale — an original open-world lantern quest, plain canvas, no libraries,
// no network requests. You are Wren, the valley's lantern courier. An ash storm snuffed
// the five beacon shrines that keep the night wraiths from the roads; gather ember
// shards, cross the vale on foot or by wind-cart, and relight every beacon.
//
// Controls: WASD / arrows move · mouse aim · click or J swing lantern · Shift sprint
// (or cart boost) · Space dash · E talk / relight · F mount or leave the wind-cart ·
// M or Tab full map · P pause · H help · Enter start.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const WORLD = { w: 5200, h: 3800 };
const TAU = Math.PI * 2;

// ---------- deterministic rng so the vale (and screenshots) are the same every load ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry(20261224);
const rand = (lo, hi) => lo + rng() * (hi - lo);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ---------- landmarks, roads, water ----------
const LANDMARKS = [
  { id: 'village', name: 'Cinderwick Village', x: 820, y: 2980, icon: '⌂' },
  { id: 'windmill', name: 'Old Tamsin Windmill', x: 1420, y: 2520, icon: '✦' },
  { id: 'lake', name: 'Mirror Lake', x: 2350, y: 2780, icon: '≈' },
  { id: 'ruins', name: 'Sunken Choir Ruins', x: 3150, y: 1980, icon: '♜' },
  { id: 'forest', name: 'Whisperpine Forest', x: 1500, y: 1250, icon: '♣' },
  { id: 'cave', name: 'Crystal Hollow', x: 3950, y: 1150, icon: '◆' },
  { id: 'pass', name: 'Ember Pass', x: 4480, y: 620, icon: '▲' },
  { id: 'harbor', name: 'Lantern Harbor', x: 4250, y: 3050, icon: '⚓' },
];
// The great road: village -> windmill -> lake bridge -> ruins -> cave -> pass, with a
// southern spur to the harbor and a forest track. Route dots guide the current quest.
const ROAD = [
  [620, 3180], [820, 2980], [1120, 2760], [1420, 2520], [1780, 2620], [2120, 2740],
  [2520, 2620], [2860, 2300], [3150, 1980], [3520, 1620], [3950, 1150], [4240, 860], [4480, 620],
];
const ROAD_SOUTH = [[2120, 2740], [2680, 2980], [3300, 3120], [3850, 3100], [4250, 3050]];
const ROAD_FOREST = [[1420, 2520], [1460, 2050], [1500, 1600], [1500, 1250], [1980, 980], [2620, 860], [3520, 1620]];
const ROADS = [ROAD, ROAD_SOUTH, ROAD_FOREST];
const LAKE = { x: 2350, y: 2880, rx: 560, ry: 300 };
const RIVER = [[4480, 420], [4050, 980], [3600, 1500], [3150, 2050], [2720, 2480], [2350, 2780], [1900, 3180], [1300, 3520], [700, 3800]];

const SHRINES = [
  { id: 0, name: 'Beacon of First Light', x: 1420, y: 2380, need: 2, lit: false, hue: '#ffb454' },
  { id: 1, name: 'Beacon of Still Water', x: 2620, y: 2520, need: 2, lit: false, hue: '#6fd3e7' },
  { id: 2, name: 'Beacon of the Choir', x: 3150, y: 1840, need: 3, lit: false, hue: '#c9a7ff' },
  { id: 3, name: 'Beacon of Whisperpine', x: 1500, y: 1080, need: 3, lit: false, hue: '#8fe388' },
  { id: 4, name: 'Beacon of the High Pass', x: 4480, y: 500, need: 4, lit: false, hue: '#ff7a6b' },
];
const NPCS = [
  { name: 'Elder Marrow', role: 'village elder', x: 880, y: 2920, color: '#8a5a3b', line: 'Wren! The ash storm took all five beacons. Gather ember shards and relight them — the wind-cart by the gate is yours.' },
  { name: 'Tamsin', role: 'miller', x: 1360, y: 2580, color: '#b56b45', line: 'My windmill still turns, but the road north is dark. Shards glint near water and old stones.' },
  { name: 'Pell', role: 'fisher', x: 2180, y: 2680, color: '#4b7a8a', line: 'Mirror Lake keeps what it catches. I saw ember shards along the shore at dawn.' },
  { name: 'Sister Vey', role: 'choir keeper', x: 3060, y: 2060, color: '#6b5a8a', line: 'The ruins sing when a beacon burns. Wraiths hate lantern light — swing it with a click.' },
  { name: 'Old Fen', role: 'forester', x: 1580, y: 1330, color: '#4a6b3f', line: 'Whisperpine drops shards after ash-rain. Mind the wraiths between the trees.' },
  { name: 'Captain Rho', role: 'harbor master', x: 4180, y: 2980, color: '#3f5a7a', line: 'No ships sail while the pass beacon is dark. Light it, courier, and the harbor owes you.' },
];
const HOUSES = [];
for (let i = 0; i < 11; i++) {
  const a = (i / 11) * TAU + rand(-0.15, 0.15);
  const r = rand(120, 300);
  HOUSES.push({ x: 820 + Math.cos(a) * r, y: 2980 + Math.sin(a) * r * 0.72, w: rand(64, 96), h: rand(48, 70), roof: pick(['#a44a3a', '#8a4a5a', '#b56b45', '#7a5a8a']), wall: pick(['#e8d8b8', '#dfc9a0', '#e2d2c0']) });
}
HOUSES.push({ x: 4180, y: 3120, w: 90, h: 62, roof: '#3f5a7a', wall: '#e8d8b8' }, { x: 4340, y: 2960, w: 76, h: 56, roof: '#a44a3a', wall: '#dfc9a0' });

function distToRoad(x, y) {
  let best = 1e9;
  for (const road of ROADS) for (let i = 0; i < road.length - 1; i++) {
    const [ax, ay] = road[i], [bx, by] = road[i + 1];
    const dx = bx - ax, dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    best = Math.min(best, dist(x, y, ax + dx * t, ay + dy * t));
  }
  return best;
}
const inLake = (x, y, pad = 0) => ((x - LAKE.x) / (LAKE.rx + pad)) ** 2 + ((y - LAKE.y) / (LAKE.ry + pad)) ** 2 < 1;

const TREES = [], ROCKS = [], FLOWERS = [], PATCHES = [], CRYSTALS = [];
for (let i = 0; i < 900; i++) {
  const forestBias = rng() < 0.45;
  const x = forestBias ? rand(700, 2400) : rand(80, WORLD.w - 80);
  const y = forestBias ? rand(500, 1900) : rand(80, WORLD.h - 80);
  if (inLake(x, y, 30) || distToRoad(x, y) < 56 || dist(x, y, 820, 2980) < 380) continue;
  TREES.push({ x, y, s: rand(0.75, 1.5), hue: pick(['#2f6b3f', '#3a7d46', '#2a5d4a', '#4a8a4a', '#6b8a3a']) });
}
for (let i = 0; i < 260; i++) {
  const x = rand(60, WORLD.w - 60), y = rand(60, WORLD.h - 60);
  if (inLake(x, y, 10) || distToRoad(x, y) < 44) continue;
  ROCKS.push({ x, y, s: rand(0.5, 1.6), a: rand(0, TAU) });
}
for (let i = 0; i < 700; i++) {
  const x = rand(60, WORLD.w - 60), y = rand(60, WORLD.h - 60);
  if (inLake(x, y, 6)) continue;
  FLOWERS.push({ x, y, c: pick(['#ffd76b', '#ff9db0', '#c9a7ff', '#ffffff', '#ffb454']) });
}
for (let i = 0; i < 130; i++) PATCHES.push({ x: rand(0, WORLD.w), y: rand(0, WORLD.h), rx: rand(140, 420), ry: rand(80, 240), a: rand(0, TAU), c: pick(['rgba(255,214,120,0.10)', 'rgba(70,140,80,0.12)', 'rgba(180,120,70,0.10)', 'rgba(90,160,190,0.08)']) });
for (let i = 0; i < 46; i++) CRYSTALS.push({ x: 3950 + rand(-260, 260), y: 1150 + rand(-200, 220), s: rand(0.6, 1.7), a: rand(-0.4, 0.4) });

// Ember shards: near water, ruins, forest, cave and along roads — the places NPCs hint at.
const SHARDS = [];
const shardSpots = [[2180, 2620], [2520, 2680], [2350, 2560], [3050, 1900], [3260, 2020], [1420, 1180], [1620, 1420], [3900, 1080], [4020, 1240], [4380, 700], [1120, 2760], [2860, 2300], [3520, 1620], [1980, 980], [3300, 3120], [880, 2820]];
for (const [x, y] of shardSpots) SHARDS.push({ x: x + rand(-40, 40), y: y + rand(-40, 40), taken: false, ph: rand(0, TAU) });
for (let i = 0; i < 26; i++) {
  const road = pick(ROADS), seg = Math.floor(rng() * (road.length - 1)), t = rng();
  const x = lerp(road[seg][0], road[seg + 1][0], t) + rand(-130, 130);
  const y = lerp(road[seg][1], road[seg + 1][1], t) + rand(-130, 130);
  if (!inLake(x, y, 20)) SHARDS.push({ x, y, taken: false, ph: rand(0, TAU) });
}

// ---------- game state ----------
const S = {
  mode: 'title', // title | play | map | pause | help | win
  t: 0, dayT: 0.32, weather: 'clear', weatherT: 0,
  cam: { x: 820, y: 2980 },
  player: { x: 820, y: 3060, vx: 0, vy: 0, dir: -Math.PI / 2, hp: 5, maxHp: 5, stamina: 1, embers: 1, swing: 0, swingCd: 0, dashCd: 0, hurt: 0, walk: 0, mounted: false },
  cart: { x: 700, y: 3120, dir: -0.6, speed: 0 },
  quest: 0, lit: 0, kills: 0, started: 0,
  wraiths: [], particles: [], floaters: [], dialog: null, banner: null, bannerT: 0,
  mouse: { x: 0, y: 0, down: false }, keys: new Set(), muted: false,
};
const questShrine = () => SHRINES.find((s) => !s.lit) || null;
function questText() {
  const s = questShrine();
  if (!s) return { title: 'The vale is lit again', body: 'All five beacons burn. Free-roam the valley, courier.' };
  const have = Math.min(S.player.embers, s.need);
  return {
    title: `Relight ${s.name}`,
    body: S.player.embers >= s.need
      ? `Reach the shrine and press E to kindle it. (${have}/${s.need} shards)`
      : `Gather ember shards (${have}/${s.need}) — they glint by water, ruins and roads.`,
  };
}
function banner(text, sub = '') { S.banner = { text, sub }; S.bannerT = 4.2; announce(text); }
function announce(text) { statusEl.textContent = text; }

// ---------- tiny synth (original sounds, only after a user gesture) ----------
let audio = null;
function beep(freq, dur = 0.12, type = 'sine', gain = 0.05, slide = 0) {
  if (S.muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch { /* audio is decoration */ }
}
const sfx = {
  pickup: () => { beep(880, 0.1, 'sine', 0.045); setTimeout(() => beep(1318, 0.14, 'sine', 0.04), 60); },
  swing: () => beep(320, 0.09, 'triangle', 0.03, -160),
  hit: () => beep(180, 0.12, 'square', 0.035, -80),
  hurt: () => beep(140, 0.2, 'sawtooth', 0.04, -60),
  kindle: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.35, 'sine', 0.05), i * 110)),
  talk: () => beep(660, 0.07, 'sine', 0.025),
};

// ---------- input ----------
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  S.keys.add(e.code);
  if (e.repeat) return;
  if (S.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) startGame();
  else if (e.code === 'KeyM' || e.code === 'Tab') S.mode = S.mode === 'map' ? 'play' : (S.mode === 'play' ? 'map' : S.mode);
  else if (e.code === 'KeyP' || e.code === 'Escape') S.mode = S.mode === 'pause' ? 'play' : (S.mode === 'play' ? 'pause' : 'play');
  else if (e.code === 'KeyH') S.mode = S.mode === 'help' ? 'play' : 'help';
  else if (S.mode === 'play' && e.code === 'KeyE') interact();
  else if (S.mode === 'play' && e.code === 'KeyF') toggleCart();
  else if (S.mode === 'play' && e.code === 'KeyJ') swing();
  else if (S.mode === 'win' && e.code === 'Enter') S.mode = 'play';
});
addEventListener('keyup', (e) => S.keys.delete(e.code));
canvas.addEventListener('mousemove', (e) => { S.mouse.x = e.clientX; S.mouse.y = e.clientY; });
canvas.addEventListener('mousedown', (e) => {
  S.mouse.down = true;
  if (S.mode === 'title') { startGame(); return; }
  if (S.mode === 'play') swing();
});
addEventListener('mouseup', () => { S.mouse.down = false; });

function startGame() {
  if (S.mode !== 'title') return;
  S.mode = 'play'; S.started = S.t;
  banner('Emberfall Vale', 'Relight the five beacons. Follow the dotted route.');
  beep(523, 0.2, 'sine', 0.04);
}
function toggleCart() {
  const p = S.player;
  if (p.mounted) { p.mounted = false; banner('You hop off the wind-cart'); return; }
  if (dist(p.x, p.y, S.cart.x, S.cart.y) < 90) {
    p.mounted = true; sfx.talk();
    banner('Wind-cart away!', 'WASD steers · Shift boosts · F dismounts');
  } else banner('The wind-cart is elsewhere', 'Look for its lantern sail on the minimap (◆).');
}
function swing() {
  const p = S.player;
  if (p.swingCd > 0 || p.mounted) return;
  p.swing = 0.22; p.swingCd = 0.38; sfx.swing();
  const aim = Math.atan2(S.mouse.y - innerHeight / 2, S.mouse.x - innerWidth / 2);
  p.dir = aim;
  for (const w of S.wraiths) {
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < 118 && Math.abs(angDiff(Math.atan2(w.y - p.y, w.x - p.x), aim)) < 1.15) {
      w.hp -= 1; w.flash = 0.15; w.x += Math.cos(aim) * 46; w.y += Math.sin(aim) * 46;
      burst(w.x, w.y, '#c9a7ff', 12); sfx.hit();
      if (w.hp <= 0) {
        S.kills++; burst(w.x, w.y, '#ffb454', 26);
        floater(w.x, w.y - 30, 'wraith banished', '#ffd76b');
        if (rng() < 0.45) SHARDS.push({ x: w.x, y: w.y, taken: false, ph: rand(0, TAU) });
      }
    }
  }
  S.wraiths = S.wraiths.filter((w) => w.hp > 0);
}
function interact() {
  const p = S.player;
  const s = questShrine();
  if (s && dist(p.x, p.y, s.x, s.y) < 110) {
    if (p.embers >= s.need) {
      p.embers -= s.need; s.lit = true; S.lit++; S.quest++;
      burst(s.x, s.y - 60, s.hue, 70, 260); sfx.kindle();
      if (S.lit >= SHRINES.length) { S.mode = 'win'; banner('All five beacons burn!', 'The roads of Emberfall Vale are safe again.'); }
      else banner(`${s.name} relit!`, `${S.lit} of 5 beacons burning. Next: ${questShrine().name}.`);
    } else banner(s.name, `It needs ${s.need} ember shards — you carry ${p.embers}.`);
    return;
  }
  const npc = NPCS.find((n) => dist(p.x, p.y, n.x, n.y) < 84);
  if (npc) { S.dialog = { name: `${npc.name} · ${npc.role}`, line: npc.line, until: S.t + 6 }; sfx.talk(); announce(npc.line); return; }
  banner('Nothing to do here', 'Follow the dotted route to your quest.');
}
function burst(x, y, color, n = 16, speed = 150) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), v = rand(speed * 0.25, speed);
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: rand(0.4, 1.1), max: 1.1, color, size: rand(2, 5) });
  }
}
function floater(x, y, text, color = '#fff') { S.floaters.push({ x, y, text, color, life: 1.6 }); }

function spawnWraiths(dt) {
  const night = S.dayT > 0.72 || S.dayT < 0.18;
  const cap = night ? 7 : 3;
  if (S.wraiths.length >= cap || rng() > dt * (night ? 0.16 : 0.05)) return;
  const s = questShrine();
  const anchor = s && rng() < 0.6 ? s : S.player;
  const a = rand(0, TAU), d = rand(420, 700);
  const x = clamp(anchor.x + Math.cos(a) * d, 60, WORLD.w - 60);
  const y = clamp(anchor.y + Math.sin(a) * d, 60, WORLD.h - 60);
  if (inLake(x, y, 20)) return;
  S.wraiths.push({ x, y, hp: 3, flash: 0, ph: rand(0, TAU), touchCd: 0 });
}

function update(dt) {
  S.t += dt;
  S.dayT = (S.dayT + dt / 300) % 1; // a five-minute day
  S.weatherT -= dt;
  if (S.weatherT <= 0) { S.weather = pick(['clear', 'clear', 'golden', 'ash']); S.weatherT = rand(35, 70); }
  if (S.bannerT > 0) S.bannerT -= dt;
  if (S.dialog && S.t > S.dialog.until) S.dialog = null;
  if (S.mode !== 'play') return;

  const p = S.player;
  const left = S.keys.has('KeyA') || S.keys.has('ArrowLeft');
  const right = S.keys.has('KeyD') || S.keys.has('ArrowRight');
  const up = S.keys.has('KeyW') || S.keys.has('ArrowUp');
  const down = S.keys.has('KeyS') || S.keys.has('ArrowDown');
  let mx = (right ? 1 : 0) - (left ? 1 : 0);
  let my = (down ? 1 : 0) - (up ? 1 : 0);
  const len = Math.hypot(mx, my) || 1; mx /= len; my /= len;
  const sprint = (S.keys.has('ShiftLeft') || S.keys.has('ShiftRight')) && p.stamina > 0.02;
  if (sprint && (mx || my)) p.stamina = Math.max(0, p.stamina - dt * 0.32);
  else p.stamina = Math.min(1, p.stamina + dt * 0.22);

  if (p.mounted) {
    const onRoad = distToRoad(p.x, p.y) < 60;
    const target = (mx || my) ? (sprint ? 560 : 380) * (onRoad ? 1.18 : 0.72) : 0;
    S.cart.speed = lerp(S.cart.speed, target, 1 - Math.exp(-dt * 2.2));
    if (mx || my) {
      const want = Math.atan2(my, mx);
      S.cart.dir += angDiff(want, S.cart.dir) * Math.min(1, dt * 5);
    }
    p.x += Math.cos(S.cart.dir) * S.cart.speed * dt;
    p.y += Math.sin(S.cart.dir) * S.cart.speed * dt;
    p.dir = S.cart.dir;
    if (S.cart.speed > 60 && rng() < dt * 22) {
      S.particles.push({ x: p.x - Math.cos(p.dir) * 34, y: p.y - Math.sin(p.dir) * 34, vx: rand(-24, 24), vy: rand(-10, 30), life: rand(0.4, 0.9), max: 0.9, color: 'rgba(216,190,150,0.55)', size: rand(4, 9) });
    }
    S.cart.x = p.x; S.cart.y = p.y;
  } else {
    let speed = sprint ? 330 : 215;
    if (inLake(p.x, p.y)) speed *= 0.45; // wading the shallows
    else if (distToRoad(p.x, p.y) < 52) speed *= 1.12;
    if (S.keys.has('Space') && p.dashCd <= 0 && (mx || my)) {
      p.x += mx * 120; p.y += my * 120; p.dashCd = 1.1;
      burst(p.x, p.y, 'rgba(255,214,120,0.8)', 10, 90); sfx.swing();
    }
    p.x += mx * speed * dt; p.y += my * speed * dt;
    if (mx || my) { p.dir = Math.atan2(my, mx); p.walk += dt * (sprint ? 13 : 9); }
  }
  p.x = clamp(p.x, 40, WORLD.w - 40); p.y = clamp(p.y, 40, WORLD.h - 40);
  // soft collision with houses and shrine stones
  for (const h of HOUSES) {
    const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 52) { p.x = h.x + (dx / d) * 52; p.y = h.y + (dy / d) * 52; }
  }
  p.swing = Math.max(0, p.swing - dt); p.swingCd = Math.max(0, p.swingCd - dt);
  p.dashCd = Math.max(0, p.dashCd - dt); p.hurt = Math.max(0, p.hurt - dt);

  for (const sh of SHARDS) {
    if (!sh.taken && dist(p.x, p.y, sh.x, sh.y) < (p.mounted ? 62 : 44)) {
      sh.taken = true; p.embers++; sfx.pickup();
      burst(sh.x, sh.y - 12, '#ffb454', 14, 110);
      floater(sh.x, sh.y - 34, '+1 ember shard', '#ffd76b');
      const s = questShrine();
      if (s && p.embers === s.need) banner('Enough shards!', `Take them to ${s.name} and press E.`);
    }
  }

  spawnWraiths(dt);
  for (const w of S.wraiths) {
    w.flash = Math.max(0, w.flash - dt); w.touchCd = Math.max(0, w.touchCd - dt);
    const d = dist(p.x, p.y, w.x, w.y);
    const lit = SHRINES.some((s) => s.lit && dist(w.x, w.y, s.x, s.y) < 340);
    if (d < 560 && !lit) {
      const a = Math.atan2(p.y - w.y, p.x - w.x) + Math.sin(S.t * 2.4 + w.ph) * 0.35;
      const sp = p.mounted ? 118 : 96;
      w.x += Math.cos(a) * sp * dt; w.y += Math.sin(a) * sp * dt;
    } else if (lit) {
      const s = SHRINES.find((x) => x.lit && dist(w.x, w.y, x.x, x.y) < 340);
      const a = Math.atan2(w.y - s.y, w.x - s.x);
      w.x += Math.cos(a) * 130 * dt; w.y += Math.sin(a) * 130 * dt;
    }
    if (d < 44 && w.touchCd <= 0 && p.hurt <= 0) {
      w.touchCd = 1.2; p.hurt = 0.9; p.hp -= 1; sfx.hurt();
      burst(p.x, p.y - 20, '#ff7a6b', 16, 130);
      floater(p.x, p.y - 52, '-1 heart', '#ff9d8a');
      if (p.hp <= 0) {
        p.hp = p.maxHp; p.x = 820; p.y = 3060; p.mounted = false;
        S.cart.x = 700; S.cart.y = 3120; S.wraiths = [];
        banner('The lantern gutters…', 'You wake in Cinderwick Village. The beacons still wait.');
      }
    }
  }

  // ambient particles: fireflies by night, drifting ash in ash weather
  if (rng() < dt * 14) {
    const night = S.dayT > 0.7 || S.dayT < 0.2;
    S.particles.push({
      x: p.x + rand(-560, 560), y: p.y + rand(-380, 380),
      vx: rand(-16, 16), vy: S.weather === 'ash' ? rand(26, 60) : rand(-14, 8),
      life: rand(1.2, 2.6), max: 2.6,
      color: S.weather === 'ash' ? 'rgba(200,190,180,0.5)' : night ? 'rgba(255,224,130,0.85)' : 'rgba(255,255,220,0.35)',
      size: rand(1.6, 3.4),
    });
  }
  for (const pt of S.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
  S.particles = S.particles.filter((pt) => pt.life > 0);
  for (const f of S.floaters) { f.y -= 34 * dt; f.life -= dt; }
  S.floaters = S.floaters.filter((f) => f.life > 0);

  S.cam.x = lerp(S.cam.x, p.x, 1 - Math.exp(-dt * 5));
  S.cam.y = lerp(S.cam.y, p.y, 1 - Math.exp(-dt * 5));
}

// ---------- rendering ----------
let VW = 1280, VH = 720, DPR = 1;
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1);
  VW = innerWidth; VH = innerHeight;
  canvas.width = Math.round(VW * DPR); canvas.height = Math.round(VH * DPR);
}
addEventListener('resize', resize); resize();

function skyTint() {
  // dayT: 0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight
  const stops = [
    [0.0, 'rgba(255,170,90,0.20)'], [0.12, 'rgba(255,220,150,0.05)'], [0.3, 'rgba(0,0,0,0)'],
    [0.48, 'rgba(255,120,70,0.22)'], [0.6, 'rgba(30,30,80,0.38)'], [0.78, 'rgba(8,10,40,0.55)'],
    [0.92, 'rgba(40,30,80,0.32)'], [1.0, 'rgba(255,170,90,0.20)'],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i], [t1, c1] = stops[i + 1];
    if (S.dayT >= t0 && S.dayT <= t1) return mixColor(c0, c1, (S.dayT - t0) / (t1 - t0));
  }
  return 'rgba(0,0,0,0)';
}
function parseRGBA(s) { const m = s.match(/[\d.]+/g).map(Number); return m; }
function mixColor(a, b, t) {
  const A = parseRGBA(a), B = parseRGBA(b);
  return `rgba(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
}
const isNight = () => S.dayT > 0.58 || S.dayT < 0.06;

function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  ctx.lineTo(x + w, y + h - r); ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  ctx.lineTo(x + r, y + h); ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + r); ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}
function text(str, x, y, size = 16, color = '#fff', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,14,24,0.55)'; ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function polyline(points, width, color, dash = null) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineWidth = width; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]);
}

function drawWorld() {
  const camX = clamp(S.cam.x, VW / 2 - 200, WORLD.w - VW / 2 + 200);
  const camY = clamp(S.cam.y, VH / 2 - 160, WORLD.h - VH / 2 + 160);
  const ox = VW / 2 - camX, oy = VH / 2 - camY;
  const view = { x0: camX - VW / 2 - 160, x1: camX + VW / 2 + 160, y0: camY - VH / 2 - 160, y1: camY + VH / 2 + 160 };
  const inView = (x, y, m = 160) => x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;

  // ground: meadow gradient + painterly patches + farmland near the village
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#7fae56'); g.addColorStop(0.55, '#6da34e'); g.addColorStop(1, '#5d9448');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  ctx.save(); ctx.translate(ox, oy);
  for (const p of PATCHES) {
    if (!inView(p.x, p.y, 460)) continue;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
    ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, TAU); ctx.fill(); ctx.restore();
  }
  // golden fields
  for (let i = 0; i < 7; i++) {
    const fx = 420 + (i % 3) * 300, fy = 2380 + Math.floor(i / 3) * 240;
    if (!inView(fx, fy, 320)) continue;
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(0.12 * (i % 2 ? 1 : -1));
    ctx.fillStyle = i % 2 ? 'rgba(217,180,92,0.82)' : 'rgba(201,168,78,0.82)'; rr(-104, -62, 208, 124, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(140,105,40,0.5)'; ctx.lineWidth = 3;
    for (let r = -48; r <= 48; r += 16) { ctx.beginPath(); ctx.moveTo(-98, r); ctx.lineTo(98, r); ctx.stroke(); }
    ctx.restore();
  }
  // mountains rim (north + east)
  for (let i = 0; i < 26; i++) {
    const mx = 200 + i * 200, my = 130 + (i % 3) * 46;
    if (!inView(mx, my, 260)) continue;
    ctx.fillStyle = '#7a8296'; ctx.beginPath();
    ctx.moveTo(mx - 150, my + 120); ctx.lineTo(mx, my - 130); ctx.lineTo(mx + 150, my + 120); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eef2f8'; ctx.beginPath();
    ctx.moveTo(mx - 44, my - 58); ctx.lineTo(mx, my - 130); ctx.lineTo(mx + 44, my - 58); ctx.lineTo(mx + 16, my - 76); ctx.lineTo(mx, my - 58); ctx.lineTo(mx - 18, my - 78); ctx.closePath(); ctx.fill();
  }
  // river + lake
  polyline(RIVER, 54, '#4a90b8'); polyline(RIVER, 38, '#63a8cc');
  ctx.fillStyle = '#5ea6c9'; ctx.beginPath(); ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#79bcd9'; ctx.beginPath(); ctx.ellipse(LAKE.x - 60, LAKE.y - 40, LAKE.rx * 0.78, LAKE.ry * 0.72, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const wx = LAKE.x - 380 + i * 96 + Math.sin(S.t * 0.8 + i) * 12, wy = LAKE.y - 120 + (i % 4) * 74;
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 26, wy - 8, wx + 54, wy); ctx.stroke();
  }
  // roads (layered: verge, dirt, centre wear) + bridge planks over the river crossing
  for (const road of ROADS) { polyline(road, 58, '#a98a5e'); polyline(road, 46, '#c2a06e'); polyline(road, 30, '#cdb07c'); }
  ctx.save(); ctx.translate(2520, 2620); ctx.rotate(-0.32);
  ctx.fillStyle = '#8a6844'; rr(-96, -34, 192, 68, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(70,48,28,0.7)'; ctx.lineWidth = 4;
  for (let i = -84; i <= 84; i += 24) { ctx.beginPath(); ctx.moveTo(i, -32); ctx.lineTo(i, 32); ctx.stroke(); }
  ctx.restore();
  for (const f of FLOWERS) {
    if (!inView(f.x, f.y, 30)) continue;
    ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, TAU); ctx.fill();
  }
  for (const r of ROCKS) {
    if (!inView(r.x, r.y, 80)) continue;
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a); ctx.scale(r.s, r.s);
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(4, 10, 22, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8d94a4'; ctx.beginPath();
    ctx.moveTo(-20, 10); ctx.lineTo(-12, -12); ctx.lineTo(6, -20); ctx.lineTo(20, -4); ctx.lineTo(16, 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aab2c2'; ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(6, -20); ctx.lineTo(12, -6); ctx.lineTo(-4, -2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const c of CRYSTALS) {
    if (!inView(c.x, c.y, 90)) continue;
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.scale(c.s, c.s);
    const glow = ctx.createRadialGradient(0, -16, 2, 0, -16, 52);
    glow.addColorStop(0, 'rgba(150,220,255,0.5)'); glow.addColorStop(1, 'rgba(150,220,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -16, 52, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9fd8f2'; ctx.beginPath(); ctx.moveTo(-11, 14); ctx.lineTo(0, -38); ctx.lineTo(11, 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8f2ff'; ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(11, 14); ctx.lineTo(1, 14); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // depth-sorted scenery + actors
  const drawables = [];
  for (const t of TREES) if (inView(t.x, t.y, 120)) drawables.push({ y: t.y, draw: () => drawTree(t) });
  for (const h of HOUSES) if (inView(h.x, h.y, 180)) drawables.push({ y: h.y + 30, draw: () => drawHouse(h) });
  drawables.push({ y: 2560, draw: drawWindmill });
  drawables.push({ y: 2080, draw: drawRuins });
  drawables.push({ y: 1250, draw: drawCave });
  drawables.push({ y: 3120, draw: drawHarbor });
  for (const s of SHRINES) drawables.push({ y: s.y + 26, draw: () => drawShrine(s) });
  for (const n of NPCS) drawables.push({ y: n.y, draw: () => drawPerson(n.x, n.y, n.color, Math.PI / 2, 0, n.name) });
  for (const w of S.wraiths) drawables.push({ y: w.y, draw: () => drawWraith(w) });
  if (!S.player.mounted) drawables.push({ y: S.cart.y, draw: () => drawCart(S.cart.x, S.cart.y, S.cart.dir, false) });
  drawables.push({ y: S.player.y + 4, draw: drawPlayer });
  drawables.sort((a, b) => a.y - b.y).forEach((d) => d.draw());

  // quest route dots from player to current shrine
  const target = questShrine();
  if (target && S.mode !== 'title') {
    const p = S.player, d = dist(p.x, p.y, target.x, target.y);
    const steps = Math.floor(d / 92);
    for (let i = 1; i < steps; i++) {
      const t = i / steps, x = lerp(p.x, target.x, t), y = lerp(p.y, target.y, t) + Math.sin(t * Math.PI) * -36;
      if (!inView(x, y, 60)) continue;
      const pulse = 0.55 + 0.45 * Math.sin(S.t * 4 - i * 0.7);
      ctx.fillStyle = `rgba(255,214,120,${0.45 + pulse * 0.5})`;
      ctx.beginPath(); ctx.arc(x, y, 8.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(90,55,20,0.65)'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  // ember shards (above ground clutter, glowing)
  for (const sh of SHARDS) {
    if (sh.taken || !inView(sh.x, sh.y, 80)) continue;
    const bob = Math.sin(S.t * 2.6 + sh.ph) * 5;
    const glow = ctx.createRadialGradient(sh.x, sh.y - 14 + bob, 2, sh.x, sh.y - 14 + bob, 44);
    glow.addColorStop(0, 'rgba(255,180,84,0.75)'); glow.addColorStop(1, 'rgba(255,180,84,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sh.x, sh.y - 14 + bob, 44, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(sh.x, sh.y - 14 + bob); ctx.rotate(Math.sin(S.t * 1.8 + sh.ph) * 0.3);
    ctx.fillStyle = '#ffb454'; ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(10, 0); ctx.lineTo(0, 17); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe3ae'; ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(10, 0); ctx.lineTo(0, 2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const pt of S.particles) {
    ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
    ctx.fillStyle = pt.color; ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of S.floaters) text(f.text, f.x, f.y, 17, f.color, 'center', 700);
  ctx.restore();

  // day/night + weather wash, lantern light punched back in at night
  ctx.fillStyle = skyTint(); ctx.fillRect(0, 0, VW, VH);
  if (S.weather === 'golden') { ctx.fillStyle = 'rgba(255,190,90,0.10)'; ctx.fillRect(0, 0, VW, VH); }
  if (isNight() || S.dayT > 0.52) {
    const p = S.player, sx = p.x + ox, sy = p.y + oy;
    const lamp = ctx.createRadialGradient(sx, sy - 18, 20, sx, sy - 18, 330);
    lamp.addColorStop(0, 'rgba(255,196,96,0.34)'); lamp.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = lamp; ctx.fillRect(0, 0, VW, VH);
    for (const s of SHRINES) if (s.lit) {
      const bx = s.x + ox, by = s.y + oy;
      if (bx < -400 || bx > VW + 400 || by < -400 || by > VH + 400) continue;
      const beam = ctx.createRadialGradient(bx, by - 70, 10, bx, by - 70, 380);
      beam.addColorStop(0, 'rgba(255,205,110,0.30)'); beam.addColorStop(1, 'rgba(255,205,110,0)');
      ctx.fillStyle = beam; ctx.fillRect(bx - 400, by - 470, 800, 800);
    }
  }
  const vig = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.42, VW / 2, VH / 2, Math.max(VW, VH) * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(8,10,20,0.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, VW, VH);
  return { ox, oy };
}

function drawTree(t) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(t.x + 6, t.y + 8, 30 * t.s, 11 * t.s, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#6b4a2f'; ctx.fillRect(t.x - 4 * t.s, t.y - 16 * t.s, 8 * t.s, 24 * t.s);
  const layers = [[0, -52, 34], [-20, -34, 26], [20, -34, 26], [0, -78, 24]];
  for (const [dx, dy, r] of layers) {
    ctx.fillStyle = t.hue; ctx.beginPath(); ctx.arc(t.x + dx * t.s, t.y + dy * t.s, r * t.s, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,200,0.20)';
  ctx.beginPath(); ctx.arc(t.x - 10 * t.s, t.y - 66 * t.s, 15 * t.s, 0, TAU); ctx.fill();
}
function drawHouse(h) {
  ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.beginPath(); ctx.ellipse(h.x + 8, h.y + h.h / 2 + 8, h.w * 0.62, 14, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = h.wall; rr(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,60,0.55)'; ctx.lineWidth = 3; rr(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h, 6); ctx.stroke();
  ctx.fillStyle = h.roof; ctx.beginPath();
  ctx.moveTo(h.x - h.w / 2 - 12, h.y - h.h / 2 + 6); ctx.lineTo(h.x, h.y - h.h / 2 - 34); ctx.lineTo(h.x + h.w / 2 + 12, h.y - h.h / 2 + 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath();
  ctx.moveTo(h.x - h.w / 2 - 12, h.y - h.h / 2 + 6); ctx.lineTo(h.x, h.y - h.h / 2 - 34); ctx.lineTo(h.x, h.y - h.h / 2 + 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6b4a2f'; rr(h.x - 11, h.y + 2, 22, h.h / 2 - 2, 8); ctx.fill();
  ctx.fillStyle = isNight() ? '#ffd76b' : '#9fc4d8';
  rr(h.x - h.w / 2 + 12, h.y - 12, 16, 16, 3); ctx.fill(); rr(h.x + h.w / 2 - 28, h.y - 12, 16, 16, 3); ctx.fill();
}
function drawWindmill() {
  const x = 1420, y = 2520;
  ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.beginPath(); ctx.ellipse(x + 10, y + 66, 62, 16, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e2d2b2'; ctx.beginPath();
  ctx.moveTo(x - 42, y + 64); ctx.lineTo(x - 24, y - 92); ctx.lineTo(x + 24, y - 92); ctx.lineTo(x + 42, y + 64); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a44a3a'; ctx.beginPath(); ctx.moveTo(x - 34, y - 88); ctx.lineTo(x, y - 132); ctx.lineTo(x + 34, y - 88); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6b4a2f'; rr(x - 13, y + 18, 26, 46, 10); ctx.fill();
  ctx.fillStyle = isNight() ? '#ffd76b' : '#9fc4d8'; rr(x - 9, y - 58, 18, 20, 4); ctx.fill();
  ctx.save(); ctx.translate(x, y - 104); ctx.rotate(S.t * 0.55);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -104); ctx.stroke();
    ctx.fillStyle = 'rgba(248,240,220,0.92)'; ctx.beginPath();
    ctx.moveTo(4, -104); ctx.lineTo(38, -88); ctx.lineTo(38, -34); ctx.lineTo(4, -22); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#5a4028'; ctx.beginPath(); ctx.arc(x, y - 104, 10, 0, TAU); ctx.fill();
}
function drawRuins() {
  const x = 3150, y = 1980;
  ctx.fillStyle = 'rgba(120,115,140,0.30)'; ctx.beginPath(); ctx.ellipse(x, y + 30, 230, 92, 0, 0, TAU); ctx.fill();
  for (let i = 0; i < 7; i++) {
    const px = x - 180 + i * 60, ph = [86, 54, 102, 66, 94, 46, 78][i];
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(px + 6, y + 44, 30, 10, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#b8b4c4'; rr(px - 17, y + 40 - ph, 34, ph, 5); ctx.fill();
    ctx.fillStyle = '#d4d0e0'; rr(px - 22, y + 34 - ph, 44, 14, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(90,86,110,0.5)'; ctx.lineWidth = 2;
    for (let fy = y + 30 - ph; fy < y + 34; fy += 22) { ctx.beginPath(); ctx.moveTo(px - 10, fy); ctx.lineTo(px - 10, fy + 14); ctx.moveTo(px + 10, fy); ctx.lineTo(px + 10, fy + 14); ctx.stroke(); }
  }
  ctx.fillStyle = '#a8a4ba'; rr(x - 196, y - 74, 150, 16, 6); ctx.fill(); rr(x + 40, y - 66, 156, 16, 6); ctx.fill();
}
function drawCave() {
  const x = 3950, y = 1150;
  ctx.fillStyle = '#6e7688'; ctx.beginPath();
  ctx.moveTo(x - 190, y + 90); ctx.quadraticCurveTo(x - 170, y - 150, x, y - 170);
  ctx.quadraticCurveTo(x + 180, y - 140, x + 190, y + 90); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#828ca0'; ctx.beginPath();
  ctx.moveTo(x - 190, y + 90); ctx.quadraticCurveTo(x - 170, y - 150, x, y - 170); ctx.lineTo(x - 30, y + 90); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#141824'; ctx.beginPath();
  ctx.moveTo(x - 74, y + 90); ctx.quadraticCurveTo(x - 66, y - 66, x, y - 78);
  ctx.quadraticCurveTo(x + 70, y - 62, x + 74, y + 90); ctx.closePath(); ctx.fill();
  const glow = ctx.createRadialGradient(x, y, 6, x, y, 130);
  glow.addColorStop(0, 'rgba(140,215,255,0.5)'); glow.addColorStop(1, 'rgba(140,215,255,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 130, 0, TAU); ctx.fill();
}
function drawHarbor() {
  const x = 4250, y = 3050;
  ctx.fillStyle = '#8a6844'; rr(x - 30, y + 30, 300, 44, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(70,48,28,0.65)'; ctx.lineWidth = 4;
  for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(x - 12 + i * 34, y + 32); ctx.lineTo(x - 12 + i * 34, y + 72); ctx.stroke(); }
  for (const [bx, by, c] of [[x + 90, y + 118, '#a44a3a'], [x + 220, y + 96, '#3f5a7a']]) {
    ctx.fillStyle = c; ctx.beginPath();
    ctx.moveTo(bx - 58, by); ctx.lineTo(bx + 58, by); ctx.lineTo(bx + 34, by + 30); ctx.lineTo(bx - 34, by + 30); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 76); ctx.stroke();
    ctx.fillStyle = 'rgba(248,240,220,0.95)'; ctx.beginPath();
    ctx.moveTo(bx + 4, by - 74); ctx.lineTo(bx + 44, by - 8); ctx.lineTo(bx + 4, by - 8); ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 5; i++) {
    const lx = x - 60 + i * 86;
    ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(lx, y + 34); ctx.lineTo(lx, y - 34); ctx.stroke();
    const glow = ctx.createRadialGradient(lx, y - 42, 2, lx, y - 42, 42);
    glow.addColorStop(0, 'rgba(255,205,110,0.85)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, y - 42, 42, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd76b'; ctx.beginPath(); ctx.arc(lx, y - 42, 7, 0, TAU); ctx.fill();
  }
}
function drawShrine(s) {
  const pulse = 0.75 + 0.25 * Math.sin(S.t * 3 + s.id);
  ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.beginPath(); ctx.ellipse(s.x + 6, s.y + 34, 58, 16, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#9aa0b2'; ctx.beginPath(); ctx.ellipse(s.x, s.y + 28, 62, 22, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#b4bac9'; ctx.beginPath(); ctx.ellipse(s.x, s.y + 20, 48, 17, 0, 0, TAU); ctx.fill();
  for (const dx of [-40, 40]) {
    ctx.fillStyle = '#a8aebf'; rr(s.x + dx - 10, s.y - 66, 20, 92, 6); ctx.fill();
    ctx.fillStyle = '#c6cbd9'; rr(s.x + dx - 14, s.y - 76, 28, 14, 4); ctx.fill();
  }
  ctx.fillStyle = '#8d94a8'; rr(s.x - 54, s.y - 92, 108, 18, 6); ctx.fill();
  // brazier bowl + flame (or cold ash)
  ctx.fillStyle = '#5a4a3a'; ctx.beginPath();
  ctx.moveTo(s.x - 30, s.y - 8); ctx.lineTo(s.x + 30, s.y - 8); ctx.lineTo(s.x + 16, s.y + 18); ctx.lineTo(s.x - 16, s.y + 18); ctx.closePath(); ctx.fill();
  if (s.lit) {
    const glow = ctx.createRadialGradient(s.x, s.y - 34, 4, s.x, s.y - 34, 150 * pulse);
    glow.addColorStop(0, 'rgba(255,205,110,0.65)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(s.x, s.y - 34, 150 * pulse, 0, TAU); ctx.fill();
    for (const [w, h, c] of [[26, 62, '#ff8a3d'], [17, 46, '#ffb454'], [9, 30, '#ffe3ae']]) {
      ctx.fillStyle = c; ctx.beginPath();
      const sway = Math.sin(S.t * 6 + s.id) * 5;
      ctx.moveTo(s.x - w / 2, s.y - 8);
      ctx.quadraticCurveTo(s.x - w / 2, s.y - 8 - h * 0.55, s.x + sway, s.y - 8 - h * pulse);
      ctx.quadraticCurveTo(s.x + w / 2, s.y - 8 - h * 0.55, s.x + w / 2, s.y - 8);
      ctx.closePath(); ctx.fill();
    }
    // beacon beam into the sky
    const beam = ctx.createLinearGradient(s.x, s.y - 60, s.x, s.y - 560);
    beam.addColorStop(0, 'rgba(255,214,120,0.34)'); beam.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = beam; ctx.beginPath();
    ctx.moveTo(s.x - 13, s.y - 56); ctx.lineTo(s.x + 13, s.y - 56); ctx.lineTo(s.x + 44, s.y - 560); ctx.lineTo(s.x - 44, s.y - 560); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#4a4a52'; ctx.beginPath(); ctx.ellipse(s.x, s.y - 10, 24, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,150,80,0.5)'; ctx.beginPath(); ctx.arc(s.x - 6, s.y - 12, 3.4, 0, TAU); ctx.arc(s.x + 8, s.y - 10, 2.6, 0, TAU); ctx.fill();
  }
  if (dist(S.player.x, S.player.y, s.x, s.y) < 620) text(s.lit ? '✦ ' + s.name : s.name, s.x, s.y - 118, 16, s.lit ? '#ffe3ae' : 'rgba(255,255,255,0.92)', 'center', 700);
}
function drawPerson(x, y, cloak, dir, walk, name = '') {
  const bob = Math.abs(Math.sin(walk)) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 16, 17, 6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = cloak; ctx.beginPath();
  ctx.moveTo(x - 14, y + 16 - bob); ctx.quadraticCurveTo(x - 15, y - 16 - bob, x, y - 22 - bob);
  ctx.quadraticCurveTo(x + 15, y - 16 - bob, x + 14, y + 16 - bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(x, y - 26 - bob, 10.5, 0, TAU); ctx.fill();
  ctx.fillStyle = cloak; ctx.beginPath(); ctx.arc(x, y - 30 - bob, 11.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillStyle = '#2a2118';
  const ex = Math.cos(dir) * 3.4, ey = Math.sin(dir) * 2;
  ctx.beginPath(); ctx.arc(x - 3.6 + ex, y - 25 - bob + ey, 1.7, 0, TAU); ctx.arc(x + 3.6 + ex, y - 25 - bob + ey, 1.7, 0, TAU); ctx.fill();
  if (name) text(name, x, y - 52, 13.5, 'rgba(255,255,255,0.95)', 'center', 600);
}
function drawCart(x, y, dir, withPlayer) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(dir);
  ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.beginPath(); ctx.ellipse(4, 16, 52, 15, 0, 0, TAU); ctx.fill();
  for (const [wx, wy] of [[-26, 20], [28, 20], [-26, -20], [28, -20]]) {
    ctx.fillStyle = '#5a4028'; ctx.beginPath(); ctx.arc(wx, wy, 13, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3.4;
    const spin = S.t * (withPlayer ? S.cart.speed / 13 : 0);
    for (let i = 0; i < 3; i++) {
      const a = spin + (i * TAU) / 3;
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(a) * 11, wy + Math.sin(a) * 11); ctx.stroke();
    }
  }
  ctx.fillStyle = '#8a6844'; rr(-44, -24, 92, 48, 12); ctx.fill();
  ctx.fillStyle = '#a87e50'; rr(-44, -24, 92, 18, 12); ctx.fill();
  // sail canopy
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-6, -64); ctx.stroke();
  ctx.fillStyle = '#f2e3c2'; ctx.beginPath();
  ctx.moveTo(-2, -64); ctx.quadraticCurveTo(40, -48, 30, -6); ctx.lineTo(-2, -6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d96b4a'; ctx.beginPath();
  ctx.moveTo(-2, -64); ctx.quadraticCurveTo(24, -54, 26, -34); ctx.lineTo(-2, -30); ctx.closePath(); ctx.fill();
  // lantern at the prow
  const glow = ctx.createRadialGradient(52, 0, 2, 52, 0, 54);
  glow.addColorStop(0, 'rgba(255,205,110,0.8)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(52, 0, 54, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd76b'; ctx.beginPath(); ctx.arc(52, 0, 8, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawPlayer() {
  const p = S.player;
  if (p.mounted) {
    drawCart(p.x, p.y, p.dir, true);
    drawPerson(p.x - Math.cos(p.dir) * 8, p.y - Math.sin(p.dir) * 8 - 8, '#b5533c', p.dir, 0);
    return;
  }
  if (p.hurt > 0 && Math.floor(S.t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  drawPerson(p.x, p.y, '#b5533c', p.dir, p.walk);
  ctx.globalAlpha = 1;
  // lantern in hand + swing arc
  const lx = p.x + Math.cos(p.dir) * 22, ly = p.y - 12 + Math.sin(p.dir) * 10;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 86);
  glow.addColorStop(0, 'rgba(255,205,110,0.55)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, 86, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5a4028'; rr(lx - 6, ly - 9, 12, 18, 4); ctx.fill();
  ctx.fillStyle = '#ffd76b'; ctx.beginPath(); ctx.arc(lx, ly, 5.4, 0, TAU); ctx.fill();
  if (p.swing > 0) {
    const t = 1 - p.swing / 0.22;
    ctx.save(); ctx.translate(p.x, p.y - 12); ctx.rotate(p.dir);
    ctx.strokeStyle = `rgba(255,220,150,${0.85 * (1 - t)})`; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 76, -1.15 + t * 1.7, -0.25 + t * 1.7); ctx.stroke();
    ctx.restore();
  }
  text('Wren · lantern courier', p.x, p.y - 58, 13.5, '#ffe9c4', 'center', 700);
}
function drawWraith(w) {
  const hover = Math.sin(S.t * 3 + w.ph) * 6;
  ctx.fillStyle = 'rgba(20,16,40,0.35)'; ctx.beginPath(); ctx.ellipse(w.x + 4, w.y + 22, 24, 8, 0, 0, TAU); ctx.fill();
  const body = w.flash > 0 ? '#e6dcff' : '#3a3358';
  ctx.fillStyle = body; ctx.beginPath();
  ctx.moveTo(w.x - 22, w.y + 18 + hover);
  ctx.quadraticCurveTo(w.x - 26, w.y - 30 + hover, w.x, w.y - 42 + hover);
  ctx.quadraticCurveTo(w.x + 26, w.y - 30 + hover, w.x + 22, w.y + 18 + hover);
  for (let i = 0; i < 4; i++) {
    const fx = w.x + 16 - i * 11;
    ctx.quadraticCurveTo(fx - 3, w.y + 30 + hover + Math.sin(S.t * 7 + w.ph + i) * 5, fx - 8, w.y + 18 + hover);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#bfe9ff';
  ctx.beginPath(); ctx.arc(w.x - 8, w.y - 24 + hover, 3.6, 0, TAU); ctx.arc(w.x + 8, w.y - 24 + hover, 3.6, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(10,14,24,0.65)'; rr(w.x - 20, w.y - 62 + hover, 40, 7, 3.5); ctx.fill();
  ctx.fillStyle = '#c9a7ff'; rr(w.x - 19, w.y - 61 + hover, 38 * (w.hp / 3), 5, 2.5); ctx.fill();
}

// ---------- HUD, minimap, full map, screens ----------
function panel(x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(16,22,36,${alpha})`; rr(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.35)'; ctx.lineWidth = 1.6; rr(x, y, w, h, 14); ctx.stroke();
}
function heart(x, y, full) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, 1);
  ctx.fillStyle = full ? '#ff6b7a' : 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(0, 7); ctx.bezierCurveTo(-13, -3, -8, -14, 0, -6);
  ctx.bezierCurveTo(8, -14, 13, -3, 0, 7); ctx.fill(); ctx.restore();
}
function clockLabel() {
  const names = [[0.06, 'Dawn'], [0.3, 'Morning'], [0.46, 'Afternoon'], [0.58, 'Dusk'], [0.78, 'Night'], [1.01, 'Deep night']];
  const label = names.find(([t]) => S.dayT < t)[1];
  const icon = S.dayT > 0.56 && S.dayT < 0.94 ? '☾' : '☀';
  const weather = { clear: 'clear skies', golden: 'golden haze', ash: 'ash-rain' }[S.weather];
  return `${icon} ${label} · ${weather}`;
}
function drawMinimap() {
  const w = 252, h = 184, x = VW - w - 18, y = 18;
  panel(x - 8, y - 8, w + 16, h + 44, 0.78);
  text('EMBERFALL VALE', x + 4, y + 12, 13, '#ffd98f', 'left', 800);
  text(clockLabel().split(' · ')[0], x + w - 4, y + 12, 12.5, 'rgba(255,255,255,0.85)', 'right', 600);
  const mx = x, my = y + 26, sx = w / WORLD.w, sy = (h - 22) / WORLD.h;
  const px = (wx) => mx + wx * sx, py = (wy) => my + wy * sy;
  ctx.save(); rr(mx, my, w, h - 22, 10); ctx.clip();
  ctx.fillStyle = '#5d8a48'; ctx.fillRect(mx, my, w, h);
  ctx.fillStyle = '#5ea6c9'; ctx.beginPath(); ctx.ellipse(px(LAKE.x), py(LAKE.y), LAKE.rx * sx, LAKE.ry * sy, 0, 0, TAU); ctx.fill();
  for (const road of ROADS) {
    ctx.beginPath(); road.forEach(([rx, ry], i) => (i ? ctx.lineTo(px(rx), py(ry)) : ctx.moveTo(px(rx), py(ry))));
    ctx.strokeStyle = '#d8bc82'; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
  }
  for (const lm of LANDMARKS) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(px(lm.x), py(lm.y), 2.6, 0, TAU); ctx.fill(); }
  for (const s of SHRINES) {
    ctx.fillStyle = s.lit ? '#ffd76b' : '#8d94a8';
    ctx.save(); ctx.translate(px(s.x), py(s.y)); ctx.rotate(Math.PI / 4); ctx.fillRect(-4.4, -4.4, 8.8, 8.8); ctx.restore();
  }
  if (!S.player.mounted) text('◆', px(S.cart.x), py(S.cart.y), 13, '#ffd76b', 'center', 800);
  const target = questShrine();
  if (target) {
    const pulse = 7 + Math.sin(S.t * 5) * 2.4;
    ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(px(target.x), py(target.y), pulse, 0, TAU); ctx.stroke();
  }
  ctx.save(); ctx.translate(px(S.player.x), py(S.player.y)); ctx.rotate(S.player.dir);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -5.4); ctx.lineTo(-6, 5.4); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
}
function drawHUD() {
  const p = S.player;
  panel(18, 18, 344, 118);
  for (let i = 0; i < p.maxHp; i++) heart(48 + i * 34, 48, i < p.hp);
  text(`◆ ${p.embers} ember shards`, 36, 86, 16.5, '#ffd76b', 'left', 750);
  text(`✦ ${S.lit}/5 beacons`, 344, 86, 16.5, '#ffe9c4', 'right', 750);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(36, 108, 296, 9, 4.5); ctx.fill();
  ctx.fillStyle = '#8fe388'; rr(36, 108, 296 * p.stamina, 9, 4.5); ctx.fill();
  text('stamina', 36, 128, 11.5, 'rgba(255,255,255,0.65)', 'left', 600);
  if (p.mounted) text('cart · Shift boost · F off', 344, 128, 11.5, '#ffd98f', 'right', 650);

  const q = questText();
  const qw = Math.min(560, VW - 640);
  if (qw > 260) {
    panel(VW / 2 - qw / 2, 18, qw, 78);
    text('QUEST', VW / 2 - qw / 2 + 20, 42, 12, '#ffb454', 'left', 850);
    text(q.title, VW / 2 - qw / 2 + 76, 42, 18.5, '#fff', 'left', 800);
    text(q.body, VW / 2 - qw / 2 + 20, 72, 14.5, 'rgba(255,255,255,0.88)', 'left', 550);
  }
  drawMinimap();

  // objective edge arrow + distance
  const target = questShrine();
  if (target) {
    const d = Math.round(dist(p.x, p.y, target.x, target.y) / 10);
    text(`➤ ${target.name} · ${d}m`, VW / 2, VH - 64, 16, '#ffe3ae', 'center', 750);
  }
  panel(VW / 2 - 430, VH - 46, 860, 32, 0.6);
  text('WASD move · mouse aim · click swing · Shift sprint · Space dash · E talk/relight · F wind-cart · M map · H help',
    VW / 2, VH - 29, 14.5, 'rgba(255,255,255,0.92)', 'center', 600);

  if (S.dialog) {
    panel(VW / 2 - 380, VH - 176, 760, 92, 0.86);
    text(S.dialog.name, VW / 2 - 348, VH - 146, 17, '#ffd98f', 'left', 800);
    wrapText(S.dialog.line, VW / 2 - 348, VH - 114, 696, 16.5, 'rgba(255,255,255,0.95)');
  }
  if (S.banner && S.bannerT > 0) {
    const a = clamp(S.bannerT / 0.8, 0, 1);
    ctx.globalAlpha = a;
    text(S.banner.text, VW / 2, 148, 34, '#fff3d6', 'center', 850);
    if (S.banner.sub) text(S.banner.sub, VW / 2, 184, 17.5, 'rgba(255,255,255,0.92)', 'center', 600);
    ctx.globalAlpha = 1;
  }
}
function wrapText(str, x, y, maxW, size, color) {
  ctx.font = `550 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = str.split(' '); let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) { text(line, x, yy, size, color, 'left', 550); line = word; yy += size + 7; }
    else line = trial;
  }
  if (line) text(line, x, yy, size, color, 'left', 550);
}
function drawFullMap() {
  ctx.fillStyle = 'rgba(10,14,26,0.72)'; ctx.fillRect(0, 0, VW, VH);
  const w = Math.min(VW - 120, 1080), h = Math.min(VH - 150, w * WORLD.h / WORLD.w);
  const x = VW / 2 - w / 2, y = VH / 2 - h / 2 - 12;
  panel(x - 18, y - 54, w + 36, h + 108, 0.94);
  text('Map of Emberfall Vale', x, y - 28, 26, '#ffe9c4', 'left', 850);
  text('M / Tab close · ◆ wind-cart · ✦ beacon · dotted line = your quest route', x + w, y - 28, 14.5, 'rgba(255,255,255,0.8)', 'right', 600);
  const px = (wx) => x + (wx / WORLD.w) * w, py = (wy) => y + (wy / WORLD.h) * h;
  ctx.save(); rr(x, y, w, h, 14); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#86b25c'); g.addColorStop(1, '#5d9448');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  for (const p of PATCHES) { ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(px(p.x), py(p.y), p.rx * w / WORLD.w, p.ry * h / WORLD.h, p.a, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#5ea6c9'; ctx.beginPath(); ctx.ellipse(px(LAKE.x), py(LAKE.y), LAKE.rx * w / WORLD.w, LAKE.ry * h / WORLD.h, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); RIVER.forEach(([rx, ry], i) => (i ? ctx.lineTo(px(rx), py(ry)) : ctx.moveTo(px(rx), py(ry))));
  ctx.strokeStyle = '#63a8cc'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();
  for (const road of ROADS) {
    ctx.beginPath(); road.forEach(([rx, ry], i) => (i ? ctx.lineTo(px(rx), py(ry)) : ctx.moveTo(px(rx), py(ry))));
    ctx.strokeStyle = '#e0c48c'; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(140,105,60,0.55)'; ctx.lineWidth = 1.8; ctx.stroke();
  }
  for (const t of TREES) {
    if ((t.x * 7 + t.y * 13) % 5 > 1) continue;
    ctx.fillStyle = 'rgba(38,92,52,0.75)'; ctx.beginPath(); ctx.arc(px(t.x), py(t.y), 3.4, 0, TAU); ctx.fill();
  }
  const target = questShrine();
  if (target) {
    ctx.beginPath(); ctx.moveTo(px(S.player.x), py(S.player.y));
    ctx.quadraticCurveTo(px((S.player.x + target.x) / 2), py((S.player.y + target.y) / 2) - 34, px(target.x), py(target.y));
    ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 3.4; ctx.setLineDash([2, 11]); ctx.lineCap = 'round'; ctx.stroke(); ctx.setLineDash([]);
  }
  for (const lm of LANDMARKS) {
    text(lm.icon, px(lm.x), py(lm.y) - 12, 17, '#fff', 'center', 800);
    text(lm.name, px(lm.x), py(lm.y) + 10, 13.5, '#fff8e8', 'center', 700);
  }
  for (const s of SHRINES) {
    ctx.save(); ctx.translate(px(s.x), py(s.y)); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = s.lit ? '#ffd76b' : '#79839b'; ctx.fillRect(-7, -7, 14, 14);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.strokeRect(-7, -7, 14, 14); ctx.restore();
    text(s.lit ? 'lit' : `${s.need}◆`, px(s.x) + 22, py(s.y) + 18, 12.5, s.lit ? '#ffe3ae' : 'rgba(255,255,255,0.85)', 'center', 700);
  }
  if (!S.player.mounted) text('◆ cart', px(S.cart.x), py(S.cart.y) + 20, 13, '#ffd76b', 'center', 800);
  ctx.save(); ctx.translate(px(S.player.x), py(S.player.y)); ctx.rotate(S.player.dir);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-8, -8); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#b5533c'; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
  text('YOU', px(S.player.x), py(S.player.y) - 20, 13, '#fff', 'center', 850);
  ctx.restore();
  const q = questText();
  text(`Quest: ${q.title} — ${q.body}`, x, y + h + 32, 16, '#ffe9c4', 'left', 700);
}
function drawTitle() {
  ctx.fillStyle = 'rgba(10,14,28,0.42)'; ctx.fillRect(0, 0, VW, VH);
  const cx = VW / 2;
  text('EMBERFALL VALE', cx, VH * 0.24, 76, '#fff3d6', 'center', 900);
  text('an open-world lantern quest', cx, VH * 0.24 + 58, 24, '#ffd98f', 'center', 650);
  panel(cx - 430, VH * 0.44, 860, 196, 0.82);
  wrapText('An ash storm snuffed the five beacon shrines that keep the night wraiths off the roads. You are Wren, the lantern courier: gather ember shards by lake, ruin and pinewood, cross the vale on foot or by wind-cart, and relight every beacon.',
    cx - 386, VH * 0.44 + 42, 772, 19, 'rgba(255,255,255,0.96)');
  text('WASD move · mouse aim · click swing · E talk / relight · F wind-cart · M map', cx, VH * 0.44 + 142, 16.5, '#ffd98f', 'center', 650);
  const pulse = 0.75 + 0.25 * Math.sin(S.t * 3.4);
  ctx.globalAlpha = pulse;
  text('Click or press Enter to begin', cx, VH * 0.44 + 252, 26, '#fff', 'center', 850);
  ctx.globalAlpha = 1;
}
function drawOverlayScreen(title, lines) {
  ctx.fillStyle = 'rgba(10,14,28,0.62)'; ctx.fillRect(0, 0, VW, VH);
  panel(VW / 2 - 420, VH / 2 - 210, 840, 420, 0.92);
  text(title, VW / 2, VH / 2 - 152, 40, '#ffe9c4', 'center', 880);
  lines.forEach((line, i) => text(line, VW / 2, VH / 2 - 84 + i * 38, 18.5, 'rgba(255,255,255,0.94)', 'center', 580));
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawWorld();
  if (S.mode === 'title') { drawTitle(); return; }
  drawHUD();
  if (S.mode === 'map') drawFullMap();
  else if (S.mode === 'pause') drawOverlayScreen('Paused', ['The vale holds its breath.', '', 'P or Esc to resume · M for the map · H for help']);
  else if (S.mode === 'help') drawOverlayScreen('How to play', [
    'Gather ember shards (◆) by water, ruins, pinewood and roads.',
    'Follow the dotted route to the next beacon shrine; press E to relight it.',
    'WASD / arrows move · Shift sprint · Space dash · click or J swings your lantern.',
    'F mounts the wind-cart — faster on roads. M opens the map. Talk to villagers with E.',
    'Wraiths hunt at night and guard unlit shrines. Lit beacons drive them back.',
    '', 'H to close',
  ]);
  else if (S.mode === 'win') {
    const mins = Math.max(1, Math.round((S.t - S.started) / 60));
    drawOverlayScreen('✦ All five beacons burn ✦', [
      'Ships will sail, carts will roll, and the roads of Emberfall Vale are safe.',
      `Wraiths banished: ${S.kills} · shards carried: ${S.player.embers} · journey: about ${mins} min`,
      '', 'Press Enter to keep free-roaming the vale.',
    ]);
  }
}

// ---------- deterministic screenshot scenes (?shot=1..4) ----------
function stageShot(n) {
  S.mode = 'play'; S.started = 0; S.weatherT = 999;
  const p = S.player;
  if (n === 1) { // dawn in Cinderwick Village, quest just given
    Object.assign(p, { x: 860, y: 3020, dir: -0.7, embers: 1, hp: 5, mounted: false });
    S.cart.x = 700; S.cart.y = 3120; S.dayT = 0.04; S.weather = 'golden';
    S.dialog = { name: 'Elder Marrow · village elder', line: NPCS[0].line, until: 1e9 };
    banner('Emberfall Vale', 'Relight the five beacons. Follow the dotted route.');
  } else if (n === 2) { // midday wind-cart run along Mirror Lake
    SHRINES[0].lit = true; S.lit = 1;
    Object.assign(p, { x: 2300, y: 2670, dir: 0.05, embers: 2, hp: 5, mounted: true });
    S.cart.x = p.x; S.cart.y = p.y; S.cart.dir = 0.12; S.cart.speed = 430;
    S.dayT = 0.3; S.weather = 'clear';
    banner('Wind-cart away!', 'Roads are faster. Next beacon: Still Water.');
  } else if (n === 3) { // dusk at the Choir shrine, wraiths closing in
    SHRINES[0].lit = SHRINES[1].lit = true; S.lit = 2;
    Object.assign(p, { x: 2890, y: 1990, dir: -0.6, embers: 2, hp: 5, mounted: false, swing: 0.14 });
    S.cart.x = 2920; S.cart.y = 2160; S.dayT = 0.54; S.weather = 'ash';
    S.wraiths = [
      { x: 3046, y: 1916, hp: 2, flash: 0.1, ph: 1, touchCd: 0 },
      { x: 3196, y: 1930, hp: 3, flash: 0, ph: 2.4, touchCd: 0 },
      { x: 3110, y: 2086, hp: 3, flash: 0, ph: 4.1, touchCd: 0 },
    ];
    banner('Beacon of the Choir', 'Wraiths guard the unlit shrine — swing your lantern!');
  } else { // night, full map open, three beacons lit
    SHRINES[0].lit = SHRINES[1].lit = SHRINES[2].lit = true; S.lit = 3;
    Object.assign(p, { x: 3300, y: 1760, dir: -2.2, embers: 2, hp: 5, mounted: false });
    S.cart.x = 3220; S.cart.y = 1900; S.dayT = 0.8; S.weather = 'clear';
    S.mode = 'map';
  }
  S.cam.x = p.x; S.cam.y = p.y; S.bannerT = 4.2;
  for (let i = 0; i < 70; i++) {
    S.particles.push({ x: p.x + rand(-620, 620), y: p.y + rand(-400, 400), vx: rand(-14, 14), vy: rand(-12, 20), life: rand(0.8, 2.4), max: 2.4, color: 'rgba(255,224,130,0.8)', size: rand(1.8, 3.6) });
  }
}

// ---------- main loop ----------
const params = new URLSearchParams(location.search);
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) stageShot(shot);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (S.mode === 'play' || S.mode === 'title') update(dt);
  else { S.t += dt; if (S.bannerT > 0) S.bannerT -= dt; }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce('Emberfall Vale. Press Enter to begin. WASD moves, mouse aims, click swings your lantern.');
