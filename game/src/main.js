// Tumbleworks — main.js
// Game shell: toolbar, mouse + keyboard controls, presets, the knockdown
// challenge (score + win), gravity control, pause, ?shot= deterministic
// screenshot scenes, and the render loop.
import { World } from './physics.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import {
  WORLD_W, WORLD_H, GROUND_Y, makeGround, PRESETS, PRESET_NAMES,
  spawnBall, spawnBox, spawnPlank, spawnBomb, spawnTarget, spawnWheel,
} from './scenes.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const sounds = new SoundBank();
const world = new World();

const $ = (id) => document.getElementById(id);
const hud = {
  title: $('scene-title'), hint: $('scene-hint'), score: $('score'),
  targets: $('targets'), timer: $('timer'), status: $('status'),
  toast: $('toast'), gravity: $('gravity'), gravityVal: $('gravity-val'),
};

const state = {
  tool: 'grab', // grab | ball | box | plank | spring | bomb | erase
  scene: 'challenge',
  score: 0,
  targetsTotal: 0,
  targetsDown: 0,
  startTime: 0,
  elapsed: 0,
  won: false,
  running: true,
  springFrom: null,
  dragBody: null,
  dragOffset: { x: 0, y: 0 },
  mouse: { x: 0, y: 0, down: false },
  placed: 0,
  knocked: new Set(),
};

function worldFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / WORLD_W, rect.height / WORLD_H);
  const ox = (rect.width - WORLD_W * scale) / 2, oy = (rect.height - WORLD_H * scale) / 2;
  return { x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale };
}

function countTargets() {
  const targets = world.bodies.filter((b) => b.kind === 'target');
  state.targetsTotal = targets.length;
  let down = 0;
  for (const t of targets) {
    if (t.y > GROUND_Y - 10 || Math.abs(t.angle) > 0.6 || t.x < 40 || t.x > WORLD_W - 40) down++;
  }
  state.targetsDown = down;
  return { total: targets.length, down };
}

function loadScene(name, quiet = false) {
  world.clearDynamic();
  state.knocked = new Set();
  state.score = 0; state.won = false; state.elapsed = 0; state.startTime = performance.now();
  state.scene = name;
  const fn = PRESETS[name] || PRESETS.challenge;
  const info = fn(world);
  makeGround(world);
  world.wakeAll();
  hud.title.textContent = info.name;
  hud.hint.textContent = info.hint;
  document.querySelectorAll('.preset-btn').forEach((b) => b.classList.toggle('active', b.dataset.scene === name));
  if (!quiet) { sounds.pop(); toast(`${info.name} — ${info.hint}`); }
  updateHud();
}

function toast(msg) {
  hud.toast.textContent = msg;
  hud.toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => hud.toast.classList.remove('show'), 3200);
}

function updateHud() {
  const { total, down } = countTargets();
  hud.score.textContent = `Score ${state.score}`;
  hud.targets.textContent = total ? `Targets ${down}/${total}` : 'Free play';
  hud.timer.textContent = `Time ${Math.floor(state.elapsed / 1000)}s`;
  hud.status.textContent = state.won
    ? `🏆 Challenge complete! Score ${state.score} — build something new or replay!`
    : `Bodies ${world.bodies.filter((b) => !b.static).length} · Springs ${world.springs.length} · Placed ${state.placed}`;
}

function explode(bomb) {
  const R = 190, POWER = 900;
  renderer.flash(bomb.x, bomb.y, 1);
  renderer.burst(bomb.x, bomb.y, '#ff9f1c', 26, 420);
  renderer.burst(bomb.x, bomb.y, '#666', 14, 200);
  sounds.boom();
  for (const b of [...world.bodies]) {
    if (b === bomb || b.static) continue;
    const dx = b.x - bomb.x, dy = b.y - bomb.y;
    const d = Math.hypot(dx, dy);
    if (d < R && d > 1) {
      const f = (1 - d / R) * POWER;
      b.vx += (dx / d) * f; b.vy += (dy / d) * f - 120;
      b.angVel += (Math.random() - 0.5) * 6;
      b.sleeping = false;
    }
  }
  world.remove(bomb);
  state.score += 5;
}

// --- tools ---
function setTool(tool) {
  state.tool = tool;
  state.springFrom = null;
  document.querySelectorAll('.tool-btn').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  canvas.style.cursor = tool === 'erase' ? 'not-allowed' : tool === 'grab' ? 'grab' : 'crosshair';
}

function bodyAt(x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.static) continue;
    if (b.shape === 'circle') { if (Math.hypot(b.x - x, b.y - y) <= b.r + 4) return b; }
    else {
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const dx = x - b.x, dy = y - b.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) return b;
    }
  }
  return null;
}

function placeAt(x, y) {
  const t = state.tool;
  if (t === 'ball') { spawnBall(world, x, y, 20 + Math.random() * 8); sounds.pop(); }
  else if (t === 'box') { spawnBox(world, x, y, 52, 52); sounds.pop(); }
  else if (t === 'plank') { spawnPlank(world, x, y, 140, 18, (Math.random() - 0.5) * 0.2); sounds.pop(); }
  else if (t === 'bomb') { spawnBomb(world, x, y); sounds.pop(); }
  else if (t === 'target') { spawnTarget(world, x, y); sounds.pop(); }
  else return;
  state.placed++;
  world.wakeAll();
  updateHud();
}

canvas.addEventListener('pointerdown', (e) => {
  sounds.ensure();
  const p = worldFromEvent(e);
  state.mouse = { x: p.x, y: p.y, down: true };
  canvas.setPointerCapture(e.pointerId);
  if (state.tool === 'erase') {
    const b = bodyAt(p.x, p.y);
    if (b) { renderer.burst(b.x, b.y, '#999', 10, 160); world.remove(b); sounds.pop(); updateHud(); }
    return;
  }
  if (state.tool === 'spring') {
    const b = bodyAt(p.x, p.y);
    if (b) {
      if (!state.springFrom) { state.springFrom = b; toast('Spring: now click a second body'); }
      else if (state.springFrom !== b) {
        import('./physics.js').then(({ Spring }) => {
          const s = new Spring(state.springFrom, b, 0, 0, 0, 0, { stiffness: 0.8, breakForce: 7000 });
          world.addSpring(s); sounds.spring(); toast('Spring linked — it snaps under heavy strain!');
          state.springFrom = null; updateHud();
        });
      }
    }
    return;
  }
  if (state.tool === 'grab') {
    const b = bodyAt(p.x, p.y);
    if (b) { state.dragBody = b; state.dragOffset = { x: b.x - p.x, y: b.y - p.y }; b.sleeping = false; canvas.style.cursor = 'grabbing'; }
    return;
  }
  placeAt(p.x, p.y);
});

canvas.addEventListener('pointermove', (e) => {
  const p = worldFromEvent(e);
  state.mouse = { x: p.x, y: p.y, down: state.mouse.down };
  if (state.dragBody) {
    const b = state.dragBody;
    const tx = p.x + state.dragOffset.x, ty = p.y + state.dragOffset.y;
    b.vx = (tx - b.x) * 14; b.vy = (ty - b.y) * 14;
    b.angVel *= 0.8;
  }
});

function endPointer() {
  state.mouse.down = false;
  if (state.dragBody) { state.dragBody.vx *= 0.4; state.dragBody.vy *= 0.4; state.dragBody = null; canvas.style.cursor = 'grab'; }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

// --- toolbar wiring ---
document.querySelectorAll('.tool-btn').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
document.querySelectorAll('.preset-btn').forEach((b) => b.addEventListener('click', () => loadScene(b.dataset.scene)));
$('btn-pause').addEventListener('click', () => {
  world.paused = !world.paused;
  $('btn-pause').textContent = world.paused ? '▶ Resume' : '⏸ Pause';
});
$('btn-clear').addEventListener('click', () => { loadScene(state.scene); toast('Scene reset'); });
$('btn-bomb').addEventListener('click', () => { setTool('bomb'); toast('Click anywhere to drop a bomb — boom!'); });
$('btn-sound').addEventListener('click', () => {
  sounds.enabled = !sounds.enabled;
  $('btn-sound').textContent = sounds.enabled ? '🔊 Sound on' : '🔇 Muted';
});
hud.gravity.addEventListener('input', () => {
  const g = Number(hud.gravity.value);
  world.gravity = g * 9;
  hud.gravityVal.textContent = `${g.toFixed(1)}×`;
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === '1') setTool('grab');
  else if (k === '2') setTool('ball');
  else if (k === '3') setTool('box');
  else if (k === '4') setTool('plank');
  else if (k === '5') setTool('spring');
  else if (k === '6') setTool('bomb');
  else if (k === '7') setTool('erase');
  else if (k === ' ') { e.preventDefault(); $('btn-pause').click(); }
  else if (k === 'r') loadScene(state.scene);
  else if (k === 'c') loadScene('challenge');
  else if (k === 'g') { world.gravity = world.gravity > 0 ? -Math.abs(world.gravity) : 900; toast(world.gravity < 0 ? 'Anti-gravity!' : 'Gravity restored'); }
});

// --- ?shot= deterministic scenes for screenshots ---
function applyShot() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (!shot) return false;
  const map = { tower: 'tower', collapse: 'collapse', vehicle: 'vehicle', bridge: 'bridge', catapult: 'catapult', domino: 'domino', challenge: 'challenge' };
  const scene = map[shot] || 'challenge';
  loadScene(scene, true);
  // let the sim run a beat so bodies are visibly in motion / mid-collapse
  const settle = shot === 'collapse' ? 900 : shot === 'vehicle' ? 1400 : 500;
  const t0 = performance.now();
  while (performance.now() - t0 < settle) world.step(1 / 60);
  document.body.classList.add('shot-mode');
  return true;
}

// --- main loop ---
let last = performance.now();
let fpsFrames = 0, fpsTime = 0;
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!world.paused) {
    world.step(dt);
    state.elapsed = now - state.startTime;
    // impact sounds + particles
    for (const imp of world.impacts) {
      renderer.burst(imp.x, imp.y, '#d8c9a3', Math.round(imp.strength * 10), 120);
      if (imp.strength > 0.45) sounds.thud(imp.strength);
    }
    world.impacts.length = 0;
    // bombs detonate on hard impact
    for (const b of [...world.bodies]) {
      if (b.kind === 'bomb' && b.speed() > 520) explode(b);
    }
    // challenge scoring: newly knocked targets
    const { total, down } = countTargets();
    if (total > 0 && !state.won) {
      for (const t of world.bodies.filter((b) => b.kind === 'target')) {
        const knocked = t.y > GROUND_Y - 10 || Math.abs(t.angle) > 0.6;
        if (knocked && !state.knocked.has(t.id)) {
          state.knocked.add(t.id);
          state.score += 100;
          renderer.burst(t.x, t.y, '#e5484d', 18, 300);
          sounds.win();
          toast(`Target down! +100  (${state.knocked.size}/${total})`);
        }
      }
      if (state.knocked.size >= total && total > 0) {
        state.won = true;
        state.score += Math.max(0, 300 - Math.floor(state.elapsed / 1000) * 5);
        sounds.win();
        toast(`🏆 All targets down! Final score ${state.score}`);
      }
    }
  }
  // ghost preview for spawn tools
  const view = { ghost: null, dragLine: null };
  const tool = state.tool;
  if ((tool === 'ball' || tool === 'box' || tool === 'plank' || tool === 'bomb' || tool === 'target') && state.mouse.x > 0) {
    const m = state.mouse;
    if (tool === 'ball') view.ghost = { shape: 'circle', x: m.x, y: m.y, r: 22, color: '#3f6fb5' };
    else if (tool === 'box') view.ghost = { shape: 'box', x: m.x, y: m.y, w: 52, h: 52, angle: 0, color: '#c98f4e' };
    else if (tool === 'plank') view.ghost = { shape: 'box', x: m.x, y: m.y, w: 140, h: 18, angle: 0, color: '#c98f4e' };
    else if (tool === 'bomb') view.ghost = { shape: 'circle', x: m.x, y: m.y, r: 20, color: '#22242a' };
    else if (tool === 'target') view.ghost = { shape: 'box', x: m.x, y: m.y, w: 44, h: 44, angle: 0, color: '#e5484d' };
  }
  if (state.dragBody) {
    view.dragLine = { x1: state.dragBody.x, y1: state.dragBody.y, x2: state.mouse.x, y2: state.mouse.y };
  }
  renderer.draw(world, view);
  fpsFrames++; fpsTime += dt;
  if (fpsTime >= 1) { $('fps').textContent = `${fpsFrames} fps`; fpsFrames = 0; fpsTime = 0; }
  updateHudThrottled(now);
  requestAnimationFrame(frame);
}
let lastHud = 0;
function updateHudThrottled(now) {
  if (now - lastHud > 250) { lastHud = now; updateHud(); }
}

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();
setTool('grab');
const isShot = applyShot();
if (!isShot) loadScene('challenge', true);
requestAnimationFrame(frame);
