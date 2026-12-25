// 誰占了哪裡：每張立著的紙從上面看是一條線段，再記它的高低。擺新東西、機器人走路都先問這裡，紙就不會互相穿過。
import { Matrix4, Vector3 } from 'three';
import { spanAt } from 'papercraft/lib/paperkit-2d.js';

const CELL = 4, key = (i, j) => i * 4096 + j;
const point = (px, pz, s) => { const x = s.bx - s.ax, z = s.bz - s.az, k = Math.max(0, Math.min(1, ((px - s.ax) * x + (pz - s.az) * z) / (x * x + z * z || 1))); return Math.hypot(px - s.ax - x * k, pz - s.az - z * k); };
const side = (ax, az, bx, bz, px, pz) => (bx - ax) * (pz - az) - (bz - az) * (px - ax);
const apart = (a, b) => side(a.ax, a.az, a.bx, a.bz, b.ax, b.az) * side(a.ax, a.az, a.bx, a.bz, b.bx, b.bz) < 0 && side(b.ax, b.az, b.bx, b.bz, a.ax, a.az) * side(b.ax, b.az, b.bx, b.bz, a.bx, a.bz) < 0 ? 0
  : Math.min(point(a.ax, a.az, b), point(a.bx, a.bz, b), point(b.ax, b.az, a), point(b.bx, b.bz, a));
export const line = (x, z, yaw, x0, x1, y0, y1) => { const c = Math.cos(yaw), s = Math.sin(yaw); return { ax: x + x0 * c, az: z - x0 * s, bx: x + x1 * c, bz: z - x1 * s, y0, y1 }; };

export class Room {
  constructor() { this.all = new Map(); this.cells = new Map(); this.version = 0; }
  cover(s, pad, f) { for (let i = Math.floor((Math.min(s.ax, s.bx) - pad) / CELL); i <= Math.floor((Math.max(s.ax, s.bx) + pad) / CELL); i++) for (let j = Math.floor((Math.min(s.az, s.bz) - pad) / CELL); j <= Math.floor((Math.max(s.az, s.bz) + pad) / CELL); j++) if (f(key(i, j))) return true; return false; }
  add(owner, segs) { this.version++; for (const s of segs) { s.owner = owner; this.cover(s, 0, k => { this.cells.has(k) ? this.cells.get(k).add(s) : this.cells.set(k, new Set([s])); }); } this.all.set(owner, [...this.all.get(owner) || [], ...segs]); }
  remove(owner) { for (const s of this.all.get(owner) || []) this.cover(s, 0, k => { this.cells.get(k)?.delete(s); }); this.all.delete(owner); this.version++; }
  // 一整組紙片（樹、草叢）：每張紙由下往上切成幾段，各段多寬就記多寬
  shape(node, { x, z, yaw = 0, scale = 1 }) {
    const out = [], p = new Vector3(), root = new Matrix4().makeRotationY(yaw).setPosition(x, 0, z).scale(new Vector3(scale, scale, scale));
    node.traverse(m => { const o = m.userData.card?.outline; if (!o) return; const M = new Matrix4(); for (let q = m; q && q !== node; q = q.parent) { q.updateMatrix(); if (q.matrix) M.premultiply(q.matrix); } M.premultiply(root);
      const ys = o.map(q => q[1]), lo = Math.min(...ys), hi = Math.max(...ys), n = Math.max(1, Math.ceil((hi - lo) * scale / .5));
      for (let i = 0; i < n; i++) { const a = lo + (hi - lo) * i / n, b = lo + (hi - lo) * (i + 1) / n, spans = [a + .02, (a + b) / 2, b - .02].map(y => spanAt(o, y)).filter(Boolean); if (!spans.length) continue;
        const u = Math.min(...spans.map(s => s[0])), w = Math.max(...spans.map(s => s[1])), A = p.set(u, a, 0).applyMatrix4(M).clone(), B = p.set(w, a, 0).applyMatrix4(M).clone(), C = p.set(u, b, 0).applyMatrix4(M).clone(), E = p.set(w, b, 0).applyMatrix4(M).clone(); out.push({ ax: A.x, az: A.z, bx: B.x, bz: B.z, y0: Math.min(A.y, B.y, C.y, E.y), y1: Math.max(A.y, B.y, C.y, E.y) }); } });
    return out;
  }
  hit(s, gap = .3, skip = null) { return this.cover(s, gap, k => { for (const o of this.cells.get(k) || []) if (o.owner !== skip && !(typeof skip === 'function' && skip(o.owner)) && s.y0 < o.y1 + .12 && s.y1 > o.y0 - .12 && apart(s, o) < gap) return true; return false; }); }
  near(a, b, gap = .3) { return a.y0 < b.y1 + .12 && a.y1 > b.y0 - .12 && apart(a, b) < gap; }
  free(segs, gap, skip) { return !segs.some(s => this.hit(s, gap, skip)); }
  // 從一個點往某個方向看出去（dx、dz 是單位長，每走一格升高 up），碰到誰
  ray(x, y, z, dx, dz, up, far, only = null) {
    const s = { ax: x + dx * .05, az: z + dz * .05, bx: x + dx * far, bz: z + dz * far }, seen = new Set(); let who = null, near = 1e9;
    this.cover(s, 0, k => { for (const o of this.cells.get(k) || []) { if (seen.has(o)) continue; seen.add(o); if (only && !only(o.owner)) continue; const a = side(s.ax, s.az, s.bx, s.bz, o.ax, o.az), b = side(s.ax, s.az, s.bx, s.bz, o.bx, o.bz); if (a * b > 0 || a === b) continue; const q = a / (a - b), hx = o.ax + (o.bx - o.ax) * q, hz = o.az + (o.bz - o.az) * q, d = (hx - x) * dx + (hz - z) * dz; if (d < .05 || d > far || d > near) continue; const h = y + up * d; if (h > o.y0 && h < o.y1) { near = d; who = o.owner; } } return false; });
    return who;
  }
}
