// Tumbleworks — render.js
// Canvas rendering: sky, clouds, hills, textured materials, springs,
// particles, ghost previews and the on-canvas HUD frame.
import { WORLD_W, WORLD_H, GROUND_Y } from './scenes.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.flashes = [];
    this.shake = 0;
  }
  resize(w, h) {
    this.canvas.width = w; this.canvas.height = h;
  }
  burst(x, y, color, n = 14, power = 260) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * power;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: 0.5 + Math.random() * 0.5, max: 1, color, size: 2 + Math.random() * 4 });
    }
  }
  flash(x, y, strength) { this.flashes.push({ x, y, r: 10 + strength * 60, life: 0.25, max: 0.25 }); this.shake = Math.max(this.shake, strength * 7); }

  draw(world, view) {
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    const scale = Math.min(W / WORLD_W, H / WORLD_H);
    const ox = (W - WORLD_W * scale) / 2, oy = (H - WORLD_H * scale) / 2;
    ctx.save();
    if (this.shake > 0.2) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    this.shake *= 0.85;
    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#7ec8e3'); sky.addColorStop(0.6, '#bfe6f2'); sky.addColorStop(1, '#f7e8c8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(ox, oy); ctx.scale(scale, scale);
    this.drawBackdrop(ctx);
    // ground
    ctx.fillStyle = '#5d6b4f';
    ctx.fillRect(-100, GROUND_Y, WORLD_W + 200, WORLD_H - GROUND_Y + 100);
    ctx.fillStyle = '#6d7d5c';
    ctx.fillRect(-100, GROUND_Y, WORLD_W + 200, 10);
    ctx.fillStyle = '#4a563e';
    for (let x = 0; x < WORLD_W; x += 90) { ctx.fillRect(x + ((x * 7) % 40), GROUND_Y + 26, 26, 5); }
    // springs under bodies
    for (const s of world.springs) this.drawSpring(ctx, s);
    // bodies
    const sorted = [...world.bodies].sort((a, b) => (a.static ? -1 : 0) - (b.static ? -1 : 0));
    for (const b of sorted) this.drawBody(ctx, b);
    // ghost preview
    if (view.ghost) this.drawGhost(ctx, view.ghost);
    // drag line
    if (view.dragLine) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(view.dragLine.x1, view.dragLine.y1); ctx.lineTo(view.dragLine.x2, view.dragLine.y2); ctx.stroke();
      ctx.setLineDash([]);
    }
    this.drawParticles(ctx);
    this.drawFlashes(ctx);
    ctx.restore();
    ctx.restore();
  }

  drawBackdrop(ctx) {
    // sun
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(1120, 90, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,77,0.35)';
    ctx.beginPath(); ctx.arc(1120, 90, 66, 0, Math.PI * 2); ctx.fill();
    // clouds
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[220, 110, 1], [520, 70, 0.7], [860, 150, 0.85]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 26 * s, 0, Math.PI * 2); ctx.arc(cx + 30 * s, cy - 8 * s, 22 * s, 0, Math.PI * 2); ctx.arc(cx + 58 * s, cy, 24 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // hills
    ctx.fillStyle = '#8fb573';
    ctx.beginPath(); ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(300, 520, 640, GROUND_Y); ctx.quadraticCurveTo(980, 540, 1280, GROUND_Y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a3c184';
    ctx.beginPath(); ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(420, 580, 900, GROUND_Y); ctx.quadraticCurveTo(1120, 600, 1280, GROUND_Y);
    ctx.closePath(); ctx.fill();
  }

  drawBody(ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.globalAlpha = b.sleeping ? 0.92 : 1;
    if (b.shape === 'circle') {
      const g = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, b.r * 0.1, 0, 0, b.r);
      g.addColorStop(0, lighten(b.color, 40)); g.addColorStop(1, b.color);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.stroke();
      // face / detail
      if (b.label === 'ball' || b.label === 'wheel') {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(b.r * 0.8, 0); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.arc(0, 0, Math.max(3, b.r * 0.16), 0, Math.PI * 2); ctx.fill();
      }
      if (b.label === 'bomb') {
        ctx.fillStyle = '#f5c542';
        ctx.beginPath(); ctx.arc(0, -b.r - 2, 4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#f5c542'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -b.r - 4); ctx.quadraticCurveTo(8, -b.r - 14, 2, -b.r - 18); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(12, b.r)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('💣', 0, 1);
      }
    } else {
      const hw = b.w / 2, hh = b.h / 2;
      const g = ctx.createLinearGradient(0, -hh, 0, hh);
      g.addColorStop(0, lighten(b.color, 30)); g.addColorStop(1, darken(b.color, 15));
      ctx.fillStyle = g;
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 2; ctx.strokeRect(-hw, -hh, b.w, b.h);
      if (b.label === 'plank' || b.label === 'chassis') {
        ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-hw + 6, -hh / 3); ctx.lineTo(hw - 6, -hh / 3); ctx.moveTo(-hw + 6, hh / 3); ctx.lineTo(hw - 6, hh / 3); ctx.stroke();
      }
      if (b.label === 'target') {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(0, 0, Math.min(hw, hh) * 0.55, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e5484d';
        ctx.beginPath(); ctx.arc(0, 0, Math.min(hw, hh) * 0.32, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(0, 0, Math.min(hw, hh) * 0.12, 0, Math.PI * 2); ctx.fill();
      }
      if (b.label === 'domino') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.arc(0, -hh / 2, 3, 0, Math.PI * 2); ctx.arc(0, hh / 2, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  drawSpring(ctx, s) {
    const pa = s.worldPoint(s.a, s.ax, s.ay);
    const pb = s.worldPoint(s.b, s.bx, s.by);
    ctx.strokeStyle = s.color; ctx.lineWidth = 3;
    ctx.beginPath();
    const segs = 10;
    const dx = pb.x - pa.x, dy = pb.y - pa.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const off = (i % 2 === 0 ? 1 : -1) * (i === 0 || i === segs ? 0 : 7);
      const x = pa.x + dx * t + nx * off, y = pa.y + dy * t + ny * off;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  drawGhost(ctx, g) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = g.color;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    if (g.shape === 'circle') { ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    else { ctx.translate(g.x, g.y); ctx.rotate(g.angle || 0); ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h); ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h); }
    ctx.restore();
  }

  drawParticles(ctx) {
    const dt = 1 / 60;
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.particles) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt;
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
  drawFlashes(ctx) {
    this.flashes = this.flashes.filter((f) => f.life > 0);
    for (const f of this.flashes) {
      f.life -= 1 / 60;
      ctx.globalAlpha = Math.max(0, f.life / f.max) * 0.6;
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 - f.life / f.max) + 10, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

export function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amt), g = Math.min(255, ((n >> 8) & 255) + amt), b = Math.min(255, (n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}
export function darken(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (n >> 16) - amt), g = Math.max(0, ((n >> 8) & 255) - amt), b = Math.max(0, (n & 255) - amt);
  return `rgb(${r},${g},${b})`;
}
