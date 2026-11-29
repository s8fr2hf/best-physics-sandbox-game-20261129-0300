// Tumbleworks — scenes.js
// Preset scenes and spawn helpers: towers, bridges, catapults, domino runs,
// vehicles and the knockdown challenge. All coordinates are world pixels;
// the ground sits at y = 660 in a 1280x720 playfield.
import { Body, Spring } from './physics.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 660;

const WOOD = '#c98f4e';
const WOOD_DARK = '#a86f35';
const STEEL = '#7d8aa0';
const RUBBER = '#3f6fb5';
const TARGET = '#e5484d';
const STONE = '#8d97a5';

export function makeGround(world) {
  const ground = new Body({
    kind: 'ground', shape: 'box', x: WORLD_W / 2, y: GROUND_Y + 30,
    w: WORLD_W + 200, h: 60, static: true, color: '#5d6b4f', friction: 0.8, label: 'ground',
  });
  world.add(ground);
  const left = new Body({
    kind: 'ground', shape: 'box', x: -30, y: WORLD_H / 2, w: 60, h: WORLD_H * 2,
    static: true, color: '#5d6b4f', label: 'wall',
  });
  world.add(left);
  const right = new Body({
    kind: 'ground', shape: 'box', x: WORLD_W + 30, y: WORLD_H / 2, w: 60, h: WORLD_H * 2,
    static: true, color: '#5d6b4f', label: 'wall',
  });
  world.add(right);
  return ground;
}

export function spawnBall(world, x, y, r = 22) {
  const b = new Body({ kind: 'ball', shape: 'circle', x, y, r, density: 1.2, restitution: 0.55, color: pick(['#e5484d', '#3f6fb5', '#f5a623', '#43b581', '#9b59d0']), label: 'ball' });
  world.add(b); return b;
}
export function spawnBox(world, x, y, w = 56, h = 56) {
  const b = new Body({ kind: 'box', shape: 'box', x, y, w, h, density: 1, restitution: 0.1, color: pick([WOOD, '#8d97a5', '#7fb069', '#e07a5f']), label: 'crate' });
  world.add(b); return b;
}
export function spawnPlank(world, x, y, w = 140, h = 18, angle = 0) {
  const b = new Body({ kind: 'plank', shape: 'box', x, y, w, h, angle, density: 0.8, restitution: 0.08, color: WOOD, label: 'plank' });
  world.add(b); return b;
}
export function spawnTarget(world, x, y) {
  const b = new Body({ kind: 'target', shape: 'box', x, y, w: 44, h: 44, density: 0.9, restitution: 0.2, color: TARGET, label: 'target' });
  world.add(b); return b;
}
export function spawnBomb(world, x, y) {
  const b = new Body({ kind: 'bomb', shape: 'circle', x, y, r: 20, density: 2.2, restitution: 0.3, color: '#22242a', label: 'bomb' });
  world.add(b); return b;
}
export function spawnWheel(world, x, y, r = 26) {
  const b = new Body({ kind: 'ball', shape: 'circle', x, y, r, density: 1.4, restitution: 0.3, friction: 0.9, color: '#2b2f36', label: 'wheel' });
  world.add(b); return b;
}

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function link(world, a, b, ax, ay, bx, by, breakForce = 9000) {
  const s = new Spring(a, b, ax, ay, bx, by, { stiffness: 0.9, breakForce });
  world.addSpring(s); return s;
}

// --- Presets (each returns {name, hint, targets}) ---

export function buildTower(world) {
  // A pyramid tower: each box sits astride the seam of two below, so the
  // whole stack is fully supported and stands on its own.
  const cx = 640;
  for (let row = 0; row < 5; row++) {
    const n = 5 - row;
    const y = GROUND_Y - 28 - row * 56;
    for (let i = 0; i < n; i++) {
      spawnBox(world, cx + (i - (n - 1) / 2) * 58, y, 56, 56);
    }
  }
  spawnTarget(world, cx - 170, GROUND_Y - 28);
  spawnTarget(world, cx + 170, GROUND_Y - 28);
  spawnTarget(world, cx + 310, GROUND_Y - 28);
  return { name: 'Block Tower', hint: 'Stack it higher — or knock the red targets off!' };
}

export function buildBridge(world) {
  // two stone pillars with a plank bridge deck, a ball rolls across
  const left = new Body({ kind: 'box', shape: 'box', x: 300, y: GROUND_Y - 60, w: 90, h: 120, static: false, density: 1.4, color: STONE, label: 'pillar' });
  const right = new Body({ kind: 'box', shape: 'box', x: 980, y: GROUND_Y - 60, w: 90, h: 120, static: false, density: 1.4, color: STONE, label: 'pillar' });
  world.add(left); world.add(right);
  const planks = [];
  for (let i = 0; i < 7; i++) {
    const p = spawnPlank(world, 380 + i * 86, GROUND_Y - 130, 92, 14);
    planks.push(p);
  }
  for (let i = 0; i < planks.length - 1; i++) {
    link(world, planks[i], planks[i + 1], 40, 0, -40, 0, 6000);
  }
  link(world, left, planks[0], 40, -55, -40, 0, 8000);
  link(world, right, planks[planks.length - 1], -40, -55, 40, 0, 8000);
  spawnBall(world, 340, GROUND_Y - 220, 20);
  spawnTarget(world, 640, GROUND_Y - 170);
  return { name: 'Rope Bridge', hint: 'The deck hangs on breakable ropes — roll the ball across!' };
}

export function buildCatapult(world) {
  // fulcrum + long plank arm, counterweight ball, target wall
  const fulcrum = new Body({ kind: 'box', shape: 'box', x: 420, y: GROUND_Y - 40, w: 70, h: 80, static: false, density: 1.6, color: STONE, label: 'fulcrum' });
  world.add(fulcrum);
  const arm = spawnPlank(world, 420, GROUND_Y - 110, 340, 16, -0.12);
  link(world, fulcrum, arm, 0, -35, -20, 0, 20000);
  spawnBall(world, 300, GROUND_Y - 170, 26); // counterweight
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) spawnBox(world, 980 + c * 58, GROUND_Y - 28 - r * 56, 54, 54);
  spawnTarget(world, 980, GROUND_Y - 28 - 3 * 56 - 26);
  spawnTarget(world, 1038, GROUND_Y - 28 - 3 * 56 - 26);
  return { name: 'Catapult Range', hint: 'Drop a heavy ball on the arm — launch it at the red targets!' };
}

export function buildDomino(world) {
  for (let i = 0; i < 14; i++) {
    const x = 180 + i * 62;
    const b = new Body({ kind: 'box', shape: 'box', x, y: GROUND_Y - 45, w: 16, h: 90, density: 0.7, color: pick(['#e5484d', '#f5a623', '#3f6fb5', '#43b581']), label: 'domino' });
    world.add(b);
  }
  spawnBall(world, 110, GROUND_Y - 120, 24);
  // a plank ramp at the end dropping onto a target stack
  spawnPlank(world, 1060, GROUND_Y - 150, 160, 14, 0.5);
  spawnTarget(world, 1150, GROUND_Y - 28);
  spawnTarget(world, 1150, GROUND_Y - 84);
  return { name: 'Domino Run', hint: 'Tip the first domino — chain them all into the targets!' };
}

export function buildVehicle(world) {
  // springy car: chassis + two wheels on springs, mid-air over a ramp
  const chassis = spawnPlank(world, 560, 420, 190, 22, 0.05);
  chassis.color = '#e07a5f'; chassis.label = 'chassis';
  const w1 = spawnWheel(world, 500, 470, 30);
  const w2 = spawnWheel(world, 625, 470, 30);
  for (const b of [chassis, w1, w2]) { b.vx = 520; }
  link(world, chassis, w1, -55, 8, 0, 0, 20000);
  link(world, chassis, w2, 55, 8, 0, 0, 20000);
  // ramp
  const ramp = new Body({ kind: 'box', shape: 'box', x: 880, y: GROUND_Y - 70, w: 320, h: 24, angle: -0.28, static: true, color: STEEL, label: 'ramp' });
  world.add(ramp);
  const block = new Body({ kind: 'box', shape: 'box', x: 300, y: GROUND_Y - 40, w: 90, h: 80, static: true, color: STONE, label: 'ramp' });
  world.add(block);
  for (let r = 0; r < 3; r++) spawnBox(world, 1120, GROUND_Y - 28 - r * 56, 54, 54);
  spawnTarget(world, 1120, GROUND_Y - 28 - 3 * 56 - 26);
  return { name: 'Spring Buggy', hint: 'The buggy launches off the ramp — smash the target stack!' };
}

export function buildCollapse(world) {
  // tall Jenga-ish tower already leaning, ball incoming — mid-collapse shot
  const cx = 700;
  for (let row = 0; row < 8; row++) {
    const y = GROUND_Y - 20 - row * 40;
    const horiz = row % 2 === 0;
    if (horiz) {
      spawnPlank(world, cx - 70, y, 130, 18, 0.02);
      spawnPlank(world, cx + 70, y, 130, 18, -0.02);
    } else {
      spawnPlank(world, cx, y, 130, 18, 0.05);
    }
  }
  spawnTarget(world, cx, GROUND_Y - 20 - 8 * 40 - 30);
  spawnBall(world, 240, 240, 30);
  spawnBall(world, 320, 140, 22);
  spawnBox(world, 420, 300, 60, 60);
  return { name: 'Tower Collapse', hint: 'The tower is already falling — grab pieces and build it back!' };
}

export function buildChallenge(world) {
  // knockdown challenge: wall of crates + red targets behind it
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) spawnBox(world, 880 + c * 58, GROUND_Y - 28 - r * 56, 54, 54);
  spawnTarget(world, 938, GROUND_Y - 28 - 4 * 56 - 26);
  spawnTarget(world, 996, GROUND_Y - 28 - 4 * 56 - 26);
  spawnTarget(world, 1054, GROUND_Y - 28 - 4 * 56 - 26);
  spawnPlank(world, 640, GROUND_Y - 120, 200, 16, 0.3);
  spawnBall(world, 250, 300, 24);
  spawnBall(world, 330, 180, 20);
  return { name: 'Knockdown Challenge', hint: 'Knock all 3 red targets to the ground to win!' };
}

export const PRESETS = {
  tower: buildTower,
  bridge: buildBridge,
  catapult: buildCatapult,
  domino: buildDomino,
  vehicle: buildVehicle,
  collapse: buildCollapse,
  challenge: buildChallenge,
};
export const PRESET_NAMES = {
  tower: 'Tower', bridge: 'Bridge', catapult: 'Catapult', domino: 'Dominoes',
  vehicle: 'Buggy', collapse: 'Collapse', challenge: 'Challenge',
};
