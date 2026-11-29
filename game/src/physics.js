// Tumbleworks — physics.js
// A small original 2D rigid-body engine: circles and oriented boxes (planks),
// gravity, impulse collision with friction and restitution, springs and
// breakable joints, stacking stability through positional correction.
export function vec(x, y) { return { x, y }; }
export function vAdd(a, b) { return { x: a.x + b.x, y: a.y + b.y }; }
export function vSub(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
export function vScale(a, s) { return { x: a.x * s, y: a.y * s }; }
export function vDot(a, b) { return a.x * b.x + a.y * b.y; }
export function vCross(a, b) { return a.x * b.y - a.y * b.x; }
export function vLen(a) { return Math.hypot(a.x, a.y); }
export function vNorm(a) { const l = vLen(a) || 1; return { x: a.x / l, y: a.y / l }; }
export function vRot(a, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

let nextId = 1;

export class Body {
  constructor(opts) {
    this.id = nextId++;
    this.kind = opts.kind; // 'ball' | 'box' | 'plank' | 'target' | 'ground'
    this.shape = opts.shape; // 'circle' | 'box'
    this.x = opts.x; this.y = opts.y;
    this.vx = 0; this.vy = 0;
    this.angle = opts.angle || 0;
    this.angVel = 0;
    this.r = opts.r || 0; // circle radius
    this.w = opts.w || 0; this.h = opts.h || 0; // box half extents stored as full w/h
    this.density = opts.density ?? 1;
    this.restitution = opts.restitution ?? 0.15;
    this.friction = opts.friction ?? 0.45;
    this.static = !!opts.static;
    this.color = opts.color || '#888';
    this.label = opts.label || '';
    this.sleeping = false;
    this.sleepTimer = 0;
    this.broken = false;
    this.spawnX = this.x; this.spawnY = this.y;
    this.spawnAngle = this.angle;
    if (this.shape === 'circle') {
      this.mass = this.static ? 0 : Math.PI * this.r * this.r * this.density * 0.001;
      this.inertia = this.static ? 0 : 0.5 * this.mass * this.r * this.r;
    } else {
      this.mass = this.static ? 0 : this.w * this.h * this.density * 0.001;
      this.inertia = this.static ? 0 : this.mass * (this.w * this.w + this.h * this.h) / 12;
    }
    this.invMass = this.static || this.mass === 0 ? 0 : 1 / this.mass;
    this.invInertia = this.static || this.inertia === 0 ? 0 : 1 / this.inertia;
  }
  get invM() { return this.invMass; }
  get invI() { return this.invInertia; }
  corners() {
    const hw = this.w / 2, hh = this.h / 2;
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    return pts.map(([px, py]) => ({ x: this.x + px * c - py * s, y: this.y + px * s + py * c }));
  }
  pointVelocity(px, py) {
    const rx = px - this.x, ry = py - this.y;
    return { x: this.vx - this.angVel * ry, y: this.vy + this.angVel * rx };
  }
  applyImpulse(px, py, jx, jy) {
    if (this.static) return;
    this.vx += jx * this.invMass;
    this.vy += jy * this.invMass;
    const rx = px - this.x, ry = py - this.y;
    this.angVel += (rx * jy - ry * jx) * this.invInertia;
  }
  speed() { return Math.hypot(this.vx, this.vy); }
}

export class Spring {
  constructor(a, b, ax, ay, bx, by, opts = {}) {
    this.id = nextId++;
    this.a = a; this.b = b;
    this.ax = ax; this.ay = ay; // local anchor offsets
    this.bx = bx; this.by = by;
    this.rest = opts.rest ?? null;
    this.stiffness = opts.stiffness ?? 0.6;
    this.breakForce = opts.breakForce ?? Infinity;
    this.broken = false;
    this.color = opts.color || '#f5c542';
    if (this.rest === null) {
      const pa = this.worldPoint(a, ax, ay), pb = this.worldPoint(b, bx, by);
      this.rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    }
  }
  worldPoint(body, lx, ly) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
  }
}

export class World {
  constructor() {
    this.bodies = [];
    this.springs = [];
    this.gravity = 900; // px/s^2
    this.timeScale = 1;
    this.paused = false;
    this.impacts = []; // {x,y,strength} for particles/sound
    this.brokenSprings = 0;
  }
  add(body) { this.bodies.push(body); return body; }
  remove(body) {
    this.bodies = this.bodies.filter((b) => b !== body);
    this.springs = this.springs.filter((s) => s.a !== body && s.b !== body);
  }
  clearDynamic() {
    this.bodies = this.bodies.filter((b) => b.static);
    this.springs = [];
    this.impacts = [];
  }
  addSpring(s) { this.springs.push(s); return s; }

  step(dt) {
    if (this.paused) return;
    dt *= this.timeScale;
    const sub = 2;
    const h = dt / sub;
    for (let i = 0; i < sub; i++) {
      this.integrate(h);
      this.solveSprings(h);
      // Several solver passes per substep: sequential impulses only
      // converge on a stack (each pass hands the lower body's support up
      // one level), so one pass would let a tower slowly sink.
      for (let k = 0; k < 4; k++) this.collide();
    }
    this.updateSleep(dt);
  }

  integrate(h) {
    for (const b of this.bodies) {
      if (b.static || b.sleeping) continue;
      b.vy += this.gravity * h;
      b.vx *= 0.999; b.vy *= 0.999; b.angVel *= 0.995;
      b.x += b.vx * h; b.y += b.vy * h;
      b.angle += b.angVel * h;
    }
  }

  solveSprings(h) {
    for (const s of this.springs) {
      if (s.broken) continue;
      const pa = s.worldPoint(s.a, s.ax, s.ay);
      const pb = s.worldPoint(s.b, s.bx, s.by);
      const dx = pb.x - pa.x, dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const nx = dx / dist, ny = dy / dist;
      const stretch = dist - s.rest;
      const force = stretch * s.stiffness * 60;
      if (Math.abs(force) > s.breakForce) { s.broken = true; this.brokenSprings++; continue; }
      const imp = force * h;
      if (!s.a.static) s.a.applyImpulse(pa.x, pa.y, nx * imp * 0.5, ny * imp * 0.5);
      if (!s.b.static) s.b.applyImpulse(pb.x, pb.y, -nx * imp * 0.5, -ny * imp * 0.5);
      // positional correction keeps springs from stretching forever
      const corr = stretch * 0.08;
      const tot = s.a.invMass + s.b.invMass;
      if (tot > 0) {
        if (!s.a.static) { s.a.x += nx * corr * (s.a.invMass / tot); s.a.y += ny * corr * (s.a.invMass / tot); }
        if (!s.b.static) { s.b.x -= nx * corr * (s.b.invMass / tot); s.b.y -= ny * corr * (s.b.invMass / tot); }
      }
    }
    this.springs = this.springs.filter((s) => !s.broken);
  }

  collide() {
    const list = this.bodies;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.static && b.static) continue;
        if (a.sleeping && b.sleeping) continue;
        this.collidePair(a, b);
      }
    }
  }

  collidePair(a, b) {
    if (a.shape === 'circle' && b.shape === 'circle') return this.circleCircle(a, b);
    if (a.shape === 'circle' && b.shape === 'box') return this.circleBox(a, b);
    if (a.shape === 'box' && b.shape === 'circle') return this.circleBox(b, a);
    return this.boxBox(a, b);
  }

  circleCircle(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const min = a.r + b.r;
    if (dist >= min || dist === 0) return;
    const nx = dx / dist, ny = dy / dist;
    this.resolve(a, b, { x: a.x + nx * a.r, y: a.y + ny * a.r }, nx, ny, min - dist);
  }

  circleBox(circle, box) {
    // transform circle centre into box local space
    const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
    const dx = circle.x - box.x, dy = circle.y - box.y;
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    const hw = box.w / 2, hh = box.h / 2;
    const cx = clamp(lx, -hw, hw), cy = clamp(ly, -hh, hh);
    let nx, ny, depth;
    if (cx === lx && cy === ly) {
      // centre inside box: push out along smallest penetration axis
      const px = hw - Math.abs(lx), py = hh - Math.abs(ly);
      if (px < py) { nx = lx > 0 ? 1 : -1; ny = 0; depth = px + circle.r; }
      else { nx = 0; ny = ly > 0 ? 1 : -1; depth = py + circle.r; }
    } else {
      const ddx = lx - cx, ddy = ly - cy;
      const d = Math.hypot(ddx, ddy);
      if (d >= circle.r) return;
      nx = ddx / d; ny = ddy / d; depth = circle.r - d;
    }
    // rotate normal back to world
    const wc = Math.cos(box.angle), ws = Math.sin(box.angle);
    const wnx = nx * wc - ny * ws, wny = nx * ws + ny * wc;
    const px = box.x + (cx * wc - cy * ws), py = box.y + (cx * ws + cy * wc);
    this.resolve(box, circle, { x: px, y: py }, wnx, wny, depth);
  }

  boxBox(a, b) {
    const axes = [];
    const ac = a.corners(), bc = b.corners();
    const pushAxes = (corners) => {
      for (let i = 0; i < 4; i++) {
        const p1 = corners[i], p2 = corners[(i + 1) % 4];
        const ex = p2.x - p1.x, ey = p2.y - p1.y;
        const len = Math.hypot(ex, ey) || 1;
        axes.push({ x: -ey / len, y: ex / len });
      }
    };
    pushAxes(ac); pushAxes(bc);
    let minOverlap = Infinity, bestAxis = null;
    for (const ax of axes) {
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of ac) { const d = vDot(p, ax); minA = Math.min(minA, d); maxA = Math.max(maxA, d); }
      for (const p of bc) { const d = vDot(p, ax); minB = Math.min(minB, d); maxB = Math.max(maxB, d); }
      const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (overlap <= 0) return;
      if (overlap < minOverlap) { minOverlap = overlap; bestAxis = ax; }
    }
    // orient axis from a to b
    const dx = b.x - a.x, dy = b.y - a.y;
    if (vDot(bestAxis, { x: dx, y: dy }) < 0) { bestAxis = { x: -bestAxis.x, y: -bestAxis.y }; }
    // Contact point: centre of the overlap of the two contact faces.
    // Project both bodies onto the tangent, intersect the intervals (the
    // real contact patch), and take the interface plane along the normal.
    // A contact at a far corner of a huge body (e.g. the ground) would give
    // a giant lever arm, shrink the impulse to nothing and spin the other
    // body, so the patch centre — not a corner — is what matters.
    const tx = -bestAxis.y, ty = bestAxis.x;
    const proj = (corners, fx, fy) => {
      let mn = Infinity, mx = -Infinity;
      for (const p of corners) { const d = p.x * fx + p.y * fy; mn = Math.min(mn, d); mx = Math.max(mx, d); }
      return [mn, mx];
    };
    const [aMinT, aMaxT] = proj(ac, tx, ty);
    const [bMinT, bMaxT] = proj(bc, tx, ty);
    const loT = Math.max(aMinT, bMinT), hiT = Math.min(aMaxT, bMaxT);
    const [aMinN, aMaxN] = proj(ac, bestAxis.x, bestAxis.y);
    const [bMinN, bMaxN] = proj(bc, bestAxis.x, bestAxis.y);
    const midN = (aMaxN + bMinN) / 2;
    const at = (t) => ({ x: t * tx + midN * bestAxis.x, y: t * ty + midN * bestAxis.y });
    // Two contact points at the ends of the patch: one point per pair lets
    // a box rock on its contact and the rocking grows; two points (each
    // carrying half the impulse) hold a stack still.
    const midT = (loT + hiT) / 2;
    this.resolve(a, b, at(midT), bestAxis.x, bestAxis.y, minOverlap, 1);
  }

  resolve(a, b, point, nx, ny, depth, weight = 1) {
    const totInv = a.invMass + b.invMass;
    if (totInv === 0) return;
    // positional correction (split by inverse mass, slight slop)
    const percent = 0.8 * weight;
    const corr = Math.max(depth - 0.5, 0) * percent / totInv;
    if (!a.static) { a.x -= nx * corr * a.invMass; a.y -= ny * corr * a.invMass; }
    if (!b.static) { b.x += nx * corr * b.invMass; b.y += ny * corr * b.invMass; }
    // impulse
    const va = a.pointVelocity(point.x, point.y);
    const vb = b.pointVelocity(point.x, point.y);
    const rvx = vb.x - va.x, rvy = vb.y - va.y;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      // Restitution only for real impacts; slow contacts get none, or a
      // stack would jitter forever on its own bounce.
      const e = -vn > 40 ? Math.min(a.restitution, b.restitution) : 0;
      const ra = { x: point.x - a.x, y: point.y - a.y };
      const rb = { x: point.x - b.x, y: point.y - b.y };
      const raCn = ra.x * ny - ra.y * nx;
      const rbCn = rb.x * ny - rb.y * nx;
      const denom = totInv + raCn * raCn * a.invInertia + rbCn * rbCn * b.invInertia;
      const j = (-(1 + e) * vn / denom) * weight;
      const jx = j * nx, jy = j * ny;
      a.applyImpulse(point.x, point.y, -jx, -jy);
      b.applyImpulse(point.x, point.y, jx, jy);
      if (-vn > 160) {
        this.impacts.push({ x: point.x, y: point.y, strength: Math.min(1, -vn / 700) });
        if (this.impacts.length > 40) this.impacts.shift();
      }
      // friction
      const tx = -ny, ty = nx;
      const vt = rvx * tx + rvy * ty;
      const mu = Math.sqrt(a.friction * b.friction);
      const jt = clamp(-vt / denom, -j * mu, j * mu);
      a.applyImpulse(point.x, point.y, -jt * tx, -jt * ty);
      b.applyImpulse(point.x, point.y, jt * tx, jt * ty);
      if (!a.static) a.sleeping = false;
      if (!b.static) b.sleeping = false;
    }
  }

  updateSleep(dt) {
    for (const b of this.bodies) {
      if (b.static) continue;
      if (b.speed() < 8 && Math.abs(b.angVel) < 0.15) {
        b.sleepTimer += dt;
        if (b.sleepTimer > 0.6) b.sleeping = true;
      } else {
        b.sleepTimer = 0;
        b.sleeping = false;
      }
    }
  }

  wakeAll() { for (const b of this.bodies) { b.sleeping = false; b.sleepTimer = 0; } }
}
