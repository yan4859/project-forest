// 專案的名字：立在地上的紙牌。不用澆水的是矮牌；等你澆水的是藍色高牌，水滴跟牌子是同一張紙、同一根柱子；澆過水的是綠牌加水壺。
// 位置一個一個試：不能碰到任何一張紙（room.js），再挑字最不會被擋、也最少擋到植物的。
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard } from 'papercraft/lib/paperkit-3d.js';
import * as EX from 'papercraft/examples/countryside.js';
import { line } from './room.js';

const { mix, shade } = P2, INK = '#4a3524', POLE = '#9a7046', UP = 1.3, RAD = Math.PI / 180;               // UP：鏡頭從上往下看，字會變扁，所以先拉高
const LOOK = { low: { plate: '#f8edd4', ink: INK, px: 11 }, thirsty: { plate: '#2f86bd', ink: '#ffffff', px: 12 }, watered: { plate: '#4f8f63', ink: '#ffffff', px: 12 }, zone: { plate: '#cfa066', ink: INK, px: 17 } };
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
const em = s => [...s].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e7f ? 1 : /[A-Z0-9mwMW]/.test(c) ? .66 : c === ' ' ? .28 : .54), 0);
// 換行：英文單字不拆開；能少一行就少一行，每行盡量一樣長
export function wrap(name, most = 5.7) {
  const words = name.match(/[⺀-鿿＀-￯]|[^\s⺀-鿿＀-￯]+\s*|\s+/g) || [name]; let best = null;
  const cut = (from, lines) => { if (lines.length > 3) return; if (from === words.length) { const t = lines.map(l => l.trim()).filter(Boolean), wide = Math.max(...t.map(em)), cost = Math.max(0, wide - most) * 3 + (t.length - 1) * 1.6 + wide * .3 + (t.some(l => em(l) < 1.6) && t.length > 1 ? 2 : 0); if (!best || cost < best.cost) best = { cost, t }; return; }
    let l = ''; for (let k = from; k < words.length; k++) { l += words[k]; cut(k + 1, [...lines, l]); } };
  cut(0, []); return best.t;
}
const DROP = k => { const p = [], b = (a, c, d, e) => { for (let i = 1; i <= 7; i++) { const t = i / 7, u = 1 - t; p.push([0, 1].map(j => (u ** 3 * a[j] + 3 * u * u * t * c[j] + 3 * u * t * t * d[j] + t ** 3 * e[j]) * k)); } }; p.push([0, 1.47 * k]); b([0, 1.47], [-.25, .82], [-.82, .47], [-.82, 0]); for (let i = 1; i < 12; i++) { const a = Math.PI + i / 12 * Math.PI; p.push([Math.cos(a) * .82 * k, Math.sin(a) * .82 * k]); } b([.82, 0], [.82, .47], [.25, .82], [0, 1.47]); return p; };
const DISC = k => Array.from({ length: 28 }, (_, i) => { const a = Math.PI / 2 + i / 28 * Math.PI * 2; return [Math.cos(a) * k, Math.sin(a) * k]; });
const can = (g, x, y, k) => { g.save(); g.translate(x, y); g.scale(k, k); g.beginPath(); for (const q of [[[.5, -.25], [.72, -.15], [1.25, .6], [1.05, .72], [.45, .2]], [[-.62, -.6], [.62, -.6], [.5, .5], [-.5, .5]]]) { q.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); } g.fill(); g.beginPath(); g.ellipse(-.55, .05, .5, .45, 0, 0, 7); g.lineWidth = .16; g.stroke(); g.restore(); };

// 一塊牌子長什麼樣：size＝字的大小，high＝牌子底邊離地多高（都是拉高之前的單位）
export function plan(kind, name, count, size) {
  const lines = wrap(name, kind === 'zone' ? 9 : 5.6), wide = Math.max(...lines.map(em)); let s = size, w = wide * s + s * .7; const most = kind === 'zone' ? 9 : 4.3; if (w > most) { s *= most / w; w = most; }
  const h = lines.length * s * 1.12 + s * .42, icon = kind === 'thirsty' ? .82 : kind === 'watered' ? .8 : 0, k = icon ? Math.max(.74, h * .46) : 0, pad = k * .5; w += pad;
  return { kind, name, count, lines, s, w, h, k, pad, x0: -w / 2 - (k ? k * 1.12 : 0), x1: w / 2, top: k ? Math.max(h, h / 2 - k * .14 + k * (kind === 'thirsty' ? 1.47 : .95)) : h, low: k ? Math.min(0, h / 2 - k * .14 - k * .95) : 0 };
}
// 兩個形狀疊在一起，只留最外圈：從 a 的第一點（要在 b 外面）沿著邊走，碰到另一個就換過去。兩個都要逆時針。裡面不能留線，不然紙邊會印成一條切線
export function union(a, b) {
  const out = [], all = [a, b]; let on = 0, i = 0, at = a[0], from = -1;
  for (let n = 0; n < 400; n++) {
    out.push(at); const p = all[on], to = p[(i + 1) % p.length], o = all[1 - on]; let best = null;
    for (let k = 0; k < o.length; k++) { const c = o[k], d = o[(k + 1) % o.length], rx = to[0] - at[0], ry = to[1] - at[1], sx = d[0] - c[0], sy = d[1] - c[1], z = rx * sy - ry * sx; if (z >= 0 || k === from) continue;      // 只在「另一個從裡面往外走」的地方換
      const t = ((c[0] - at[0]) * sy - (c[1] - at[1]) * sx) / z, u = ((c[0] - at[0]) * ry - (c[1] - at[1]) * rx) / z; if (t > 1e-6 && t <= 1 && u >= 0 && u < 1 && (!best || t < best.t)) best = { t, k, at: [at[0] + rx * t, at[1] + ry * t] }; }
    if (best) { from = i; on = 1 - on; i = best.k; at = best.at; } else { from = -1; i = (i + 1) % p.length; at = to; if (!on && !i) break; }
  }
  return out;
}
function outline(q, high) {
  const { w, h, k, kind } = q, W = w / 2, c = Math.min(.16, h * .16), p = kind === 'zone' ? .13 : .075, out = [[-p, 0], [p, 0], [p, high], [W - c, high], [W, high + c], [W, high + h - c], [W - c, high + h]];
  if (!k) return [...out, [-W + c, high + h], [-W, high + h - c], [-W, high + c], [-W + c, high], [-p, high]];
  const cx = -W - k * .28, cy = high + h / 2 - k * .14;
  return union([...out, [-W + c, high + h], [-W, high + h - c], [-W, high + c], [-W + c, high], [-p, high]], (kind === 'thirsty' ? DROP(k) : DISC(k * .95)).map(([x, y]) => [x + cx, y + cy]));
}
function paint(q, high, back) {
  const { kind, w, h, k, lines, s, count, pad } = q, L = LOOK[kind], m = back ? -1 : 1, W = w / 2;
  return P => {
    P.fill(POLE); P.felt(.6);
    if (kind === 'zone') P.layer(g => g.fillRect(-W - 1, high - .01, w + 2, h + 1), L.plate, { lip: .8, depth: .7 }); else P.layer(g => g.fillRect(-W, high - .01, w, h + .02), L.plate, { lip: .5, depth: .5, shadow: 0 });
    if (k) { const cx = m * (-W - k * .28), cy = high + h / 2 - k * .14, arc = kind === 'thirsty' ? DROP(k) : DISC(k * .95), fill = (g, z, dy = 0) => { g.beginPath(); arc.forEach(([x, y], i) => i ? g.lineTo(cx + x * z, cy + y * z + dy) : g.moveTo(cx + x * z, cy + y * z + dy)); g.closePath(); g.fill(); };
      P.layer(g => fill(g, 1.03), kind === 'thirsty' ? '#8fd0ef' : '#f3ead0', { lip: .8, depth: .8 });
      if (kind === 'thirsty') { P.draw(g => { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(cx - k * .42, cy + k * .3, k * .09, k * .2, -.4, 0, 7); g.fill(); }); P.text(String(count), cx, cy - k * .04, { size: k * 1.02, color: '#12456b', weight: 800, font: FONT }); } else P.draw(g => { g.fillStyle = g.strokeStyle = '#3f7a52'; can(g, cx - k * .08, cy, k * .5); }); }
    lines.forEach((t, i) => P.text(t, m * pad / 2, high + h - s * .21 - s * 1.12 * (i + .5), { size: s, color: L.ink, weight: kind === 'low' ? 600 : 700, font: FONT, maxWidth: w - pad - s * .3 }));
  };
}
export function build(forest, q, high) {
  const { H } = forest, pts = outline(q, high), node = new H.THREE.Group(), res = q.kind === 'zone' ? 60 : 84;
  const base = { paper: H.paper, pxPerUnit: res, effects: 1, edgeWidth: .03, seed: q.name.length * 7 + 3, back: false }, m = makeCard(pts, { ...base, paint: paint(q, high), thickness: .06 }); m.scale.y = UP; node.add(m);
  // 背面的字另外印一片貼上去，繞到後面看才不是反的。開頁時不急，等畫面出來、有空再印
  node.userData.finish = () => { const b = makeCard(pts.map(([x, y]) => [-x, y]).reverse(), { ...base, pxPerUnit: res * .75, paint: paint(q, high, true), thickness: .02 }); b.scale.y = UP; b.rotation.y = Math.PI; b.position.z = -.045; node.add(b); };
  return node;
}

// 牌子占的地方：一根柱子、一塊板
const body = (q, x, z, yaw, high) => { const b = (high + q.low) * UP, t = (high + q.top) * UP; return [line(x, z, yaw, -.09, .09, 0, b), line(x, z, yaw, q.x0, q.x1, b, t)]; };
// ---- 幫每個名字找地方 ----
export function place(forest) {
  const { room, trees, front } = forest, eye = { x: front.x, y: 1.5 + Math.sin(47 * RAD) * front.dist, z: front.z + Math.cos(47 * RAD) * front.dist }, { h, fovY } = forest.lens(), k = h / 2 / Math.tan(fovY * RAD / 2), out = [];
  const depth = (x, z) => (eye.y - 1.5) * Math.sin(47 * RAD) + (eye.z - z) * Math.cos(47 * RAD), size = (kind, x, z) => Math.max(kind === 'zone' ? 1 : .56, Math.min(kind === 'zone' ? 1.6 : .8, LOOK[kind].px * depth(x, z) / k));
  // 字被擋多少（鏡頭那一側有沒有紙）、擋到植物多少（背後那一側）
  const score = (q, x, z, yaw, high, own) => { let hid = 0, over = 0, n = 0; const y0 = high * UP, y1 = (high + q.h) * UP, c = Math.cos(yaw), s = Math.sin(yaw); for (const u of [-.47, -.24, 0, .24, .47]) for (const v of [.12, .5, .88]) { const w = u * (q.x1 - q.x0) + (q.x0 + q.x1) / 2, px = x + w * c, pz = z - w * s, py = y0 + (y1 - y0) * v, dx = eye.x - px, dz = eye.z - pz, d = Math.hypot(dx, dz), up = (eye.y - py) / d; n++; if (room.ray(px, py, pz, dx / d, dz / d, up, 12)) hid++; const b = room.ray(px, py, pz, -dx / d, -dz / d, -up, py / up, o => o.startsWith('tree/') || o.startsWith('sign/')); if (b) over += b.startsWith('sign/') ? 5 : b === own ? 1.4 : 1; } return { hid: hid / n, over: over / n }; };
  const pick = (id, kind, name, count, t, spots) => {
    let best = null; const i = out.findIndex(s => s.id === id); if (i >= 0) { room.remove('sign/' + id); out.splice(i, 1); } for (const [x, z, highs, extra] of spots.sort((a, b) => a[3] - b[3])) { if (best && extra >= best.cost) break; const q = plan(kind, name, count, size(kind, x, z)), yaw = Math.atan2(eye.x - x, eye.z - z) * .6;
      for (const high of highs) { if (best && extra + high * .05 >= best.cost) break; const segs = body(q, x, z, yaw, high / UP); if (!room.free(segs, .3)) continue; const s = score(q, x, z, yaw, high / UP, t && 'tree/' + t.id), cost = s.hid * 6 + s.over * 1.6 + extra + high * .05; if (!best || cost < best.cost) best = { id, kind, name, count, t, q, x, z, yaw, high: high / UP, segs, cost, ...s }; if (s.hid < .01 && s.over < .4) break; } }
    if (best) { room.add('sign/' + id, best.segs); out.push(best); } else out.push({ id, kind, name, count, t, none: true });
  };
  const steps = (a, b, d) => Array.from({ length: Math.floor((b - a) / d + 1.01) }, (_, i) => a + i * d);
  const zone = z => pick('zone/' + z.name, 'zone', z.name, 0, null, steps(z.x0 + 1.4, z.x1 - 1.4, .7).flatMap((x, i) => [-.9, -.3, .4].map(d => [x, z.z0 + d, [.5, .9, 1.4, 2], i * .03])));
  const wet = t => t.p.water === 'thirsty' ? 'thirsty' : t.p.water === 'watered' ? 'watered' : null;
  const tree = t => {
    const kind = wet(t) || 'low', small = t.body < 3 || t.shrub, id = t.id, xs = [0, .5, -.5, 1, -1, 1.5, -1.5, 2, -2, 2.6, -2.6];
    if (kind !== 'low') pick(id, kind, t.p.name, t.p.thirsty, t, xs.flatMap(d => [-.6, -.9, -1.3, -1.8].map((e, i) => [t.x + d, t.z + e, steps(Math.max(3, t.body * .7), t.body + 3.4, .25), Math.abs(d) * .7 + i * .05])));                         // 在植物後面，從樹頂上露出來
    else if (small) pick(id, kind, t.p.name, 0, t, xs.slice(0, 7).flatMap(d => [-.6, -.9, -1.3].map((e, i) => [t.x + d, t.z + e, steps(.5, 3.2, .3), Math.abs(d) * .2 + i * .05])));                                                                   // 植物矮：牌子在後面，剛好高過它
    else pick(id, kind, t.p.name, 0, t, [...[...xs, 3, -3].flatMap(d => [1.5, 1.9, 2.3, 2.7, 3.1].map((e, i) => [t.x + d, t.z + e, [.25, .5, .8], Math.abs(d) * .12 + i * .08])),          // 樹高：矮牌放後面會整塊被樹遮住，所以插在樹腳前的草地上，不碰到樹冠
      ...xs.slice(0, 7).flatMap(d => [-.6, -.9, -1.3].map(e => [t.x + d, t.z + e, steps(t.body * .7, t.body + 2.6, .25), 1.2 + Math.abs(d) * .3]))]);                                       // 前面真的被別的樹擋死了，才改插在後面、從樹頂露出來
  };
  // 先放高的，再放區域木牌，最後放矮的；後放的可能擋到先放的，所以整輪再調兩次
  const wets = trees.filter(wet).sort((a, b) => b.z - a.z), lows = trees.filter(t => !wet(t)).sort((a, b) => b.z - a.z);
  wets.forEach(tree); forest.plan.zones.forEach(zone); lows.forEach(tree);
  const look = s => s.none ? { hid: 1, over: 0 } : score(s.q, s.x, s.z, s.yaw, s.high, s.t && 'tree/' + s.t.id);
  for (let k = 0; k < 3; k++) for (const s of [...out]) if (look(s).hid > .05) s.t ? tree(s.t) : zone(forest.plan.zones.find(z => 'zone/' + z.name === s.id));
  for (const s of out) if (!s.none) Object.assign(s, look(s));
  return out;
}
