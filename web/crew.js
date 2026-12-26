// 施工隊：Agent 開工，白色紙機器人從路盡頭自己的小屋（home.js）走出來，到那棵樹旁邊跳來跳去，收工再走回去；它開了幾個子 agent，後面就跟幾個小機器人。
// 誰在哪裡由 tools/crew.py 回報（POST /api/work），這裡只管畫。眼睛橘色＝Claude，藍色＝Codex；看不出是哪棵樹的在路口。
// 動作照 papercraft 配角的做法（paper-life.js 的 critter）：單片紙一步一跳、左右搖、翻面轉身，手腳不另外做關節。
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard } from 'papercraft/lib/paperkit-3d.js';

const RAD = Math.PI / 180, MOST = 14, KIDS = 8, SIZE = .64, KID = .56, GRID = .5, PACE = 8;          // 圖高 3 → 站起來約 1.9：大樹 5.7、結果 6.5，差不多是人跟果樹
const TALL = 1.3;                                                                             // 跟樹一樣直直站在地上；鏡頭從上往下看會變矮，所以做高一點，臉才不會被壓扁
const AROUND = [[2, .2], [-2, .2], [.8, .9], [-.8, .9], [2.4, 1.1], [-2.4, 1.1], [1.6, 1.8], [-1.6, 1.8]], WIDE = 1.13 * SIZE;   // 小機器人圍在兩旁和前面，不擋住大的
const PAD = { claude: '#f08a3c', codex: '#4f9be0' };                                                 // 施工中的樹腳下那張色紙
const RINGS = [[0, 0]]; for (let q = .4; q <= 6; q += .4) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; RINGS.push([Math.cos(a) * q, Math.sin(a) * q * .7]); }
const SOFT = owner => /^dress\//.test(owner);
const EYES = { claude: ['#ff7a1a', '#ffe0b8'], codex: ['#2f9bff', '#d6f0ff'] };
// 他給的圖（1024 見方）直接當座標紙：頭佔一半、身體上下一樣寬沒有腰、手臂一條直線垂下來、短腿大鞋。k 把圖上的一格換成紙片的單位，中線 512、腳底 938
const CREAM = '#fdf3df', TAN = '#d9c19b', LINE = '#5b3a22', EAR = '#f0a029', EARS = '#c4701a', STEEL = '#6d6a6b', DARK = '#3d3c42', NAVY = '#2f4273', GLASS = '#171b27', K = 3 / 838;
const robot = ([eye, core]) => P2.drawnPiece((g, ink) => {
  const box = (x, y, w, h, r) => () => g.roundRect(x, y, w, h, r), dot = (x, y, r, ry = r) => () => g.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  const flat = (path, c) => { g.beginPath(); path(); g.fillStyle = ink(c, 'print'); g.fill(); }, line = (path, c = LINE, w = 5) => { g.beginPath(); path(); g.strokeStyle = ink(c, 'print'); g.lineWidth = w; g.stroke(); };
  const shade = (x0, y0, x1, y1, ...stops) => { const f = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([at, c]) => f.addColorStop(at, c)); return f; };
  const part = (path, c, ...tone) => { g.beginPath(); path(); g.strokeStyle = ink(LINE); g.lineWidth = 13; g.stroke(); g.fillStyle = ink(c); g.fill(); if (tone.length) flat(path, tone[0]); };      // 一塊紙：深咖啡描邊、底色、柔和的明暗
  const soft = (x0, y0, x1, y1) => shade(x0, y0, x1, y1, [0, 'rgba(255,255,255,.55)'], [.45, 'rgba(255,255,255,0)'], [1, P2.rgba(TAN, .8)]);
  const both = f => { for (const s of [1, -1]) { g.save(); g.translate(512, 0); g.scale(s, 1); g.translate(-512, 0); f(); g.restore(); } };
  g.save(); g.scale(K, -K); g.translate(-512, -938); g.lineJoin = g.lineCap = 'round';
  both(() => {                                                                                       // 腿和鞋
    part(box(400, 770, 74, 90, 24), CREAM, soft(400, 770, 474, 860)); flat(box(408, 818, 58, 18, 9), DARK);
    part(() => { g.moveTo(392, 838); g.quadraticCurveTo(436, 822, 480, 838); g.quadraticCurveTo(490, 880, 488, 918); g.quadraticCurveTo(486, 932, 470, 932); g.lineTo(372, 932); g.quadraticCurveTo(352, 932, 354, 912); g.quadraticCurveTo(358, 880, 386, 868); g.closePath(); }, CREAM, soft(380, 830, 480, 940));
    flat(() => { g.moveTo(356, 910); g.lineTo(487, 910); g.quadraticCurveTo(488, 932, 470, 932); g.lineTo(372, 932); g.quadraticCurveTo(352, 932, 356, 910); }, STEEL);
  });
  both(() => line(() => { g.moveTo(384, 872); g.quadraticCurveTo(430, 862, 462, 908); }, P2.rgba(LINE, .5), 4));
  both(() => {                                                                                       // 手臂：肩膀到手一條直線，沒有手肘
    part(() => { g.ellipse(338, 762, 25, 32, .2, 0, Math.PI * 2); }, STEEL); part(dot(362, 752, 12, 19), STEEL);
    part(() => { g.moveTo(352, 574); g.quadraticCurveTo(384, 540, 412, 580); g.lineTo(368, 734); g.quadraticCurveTo(332, 752, 298, 722); g.closePath(); }, CREAM, soft(320, 560, 380, 740));
    line(() => { g.moveTo(309, 690); g.quadraticCurveTo(342, 712, 378, 700); }, P2.rgba(LINE, .55), 4);
  });
  part(box(458, 500, 108, 60, 12), DARK);                                                            // 脖子
  part(() => { g.moveTo(436, 543); g.quadraticCurveTo(512, 528, 588, 543); g.bezierCurveTo(628, 556, 646, 650, 646, 716); g.bezierCurveTo(646, 772, 592, 802, 512, 802); g.bezierCurveTo(432, 802, 378, 772, 378, 716); g.bezierCurveTo(378, 650, 396, 556, 436, 543); }, CREAM, soft(420, 540, 600, 810));   // 身體是一整顆，沒有腰
  line(() => { g.moveTo(380, 728); g.quadraticCurveTo(512, 752, 644, 728); }, LINE, 7);
  line(box(438, 630, 150, 98, 14), P2.rgba(LINE, .4), 4); for (const x of [452, 574]) flat(dot(x, 712, 6), STEEL);
  flat(dot(512, 625, 41), LINE); flat(dot(512, 625, 36), '#a9a39c'); flat(dot(512, 625, 27), eye); flat(dot(505, 617, 14), core);
  both(() => { part(box(203, 284, 50, 100, 24), EAR, shade(0, 284, 0, 384, [0, 'rgba(255,224,150,.8)'], [.4, 'rgba(255,224,150,0)'], [1, EARS])); part(box(226, 264, 70, 136, 24), EAR, shade(0, 264, 0, 400, [0, 'rgba(255,224,150,.8)'], [.4, 'rgba(255,224,150,0)'], [1, EARS])); });   // 耳朵
  part(() => { g.moveTo(370, 108); g.quadraticCurveTo(512, 94, 655, 108); g.bezierCurveTo(725, 115, 757, 165, 762, 235); g.quadraticCurveTo(772, 318, 762, 400); g.bezierCurveTo(752, 480, 715, 508, 650, 516); g.quadraticCurveTo(512, 530, 375, 516); g.bezierCurveTo(310, 508, 272, 480, 262, 400); g.quadraticCurveTo(254, 318, 262, 235); g.bezierCurveTo(268, 165, 300, 115, 370, 108); }, CREAM, soft(360, 100, 640, 540));   // 頭
  flat(box(326, 128, 150, 26, 13), 'rgba(255,255,255,.75)'); flat(box(519, 131, 72, 67, 12), LINE); flat(box(525, 137, 60, 55, 8), NAVY);
  flat(box(300, 196, 424, 290, 88), P2.rgba(TAN, .95)); flat(box(313, 208, 398, 266, 80), LINE); flat(box(320, 214, 384, 254, 74), GLASS);   // 螢幕臉
  g.save(); g.translate(364, 258); g.rotate(-.7); flat(dot(0, 0, 25, 11), 'rgba(255,255,255,.55)'); g.restore();
  for (const x of [427, 597]) { for (let d = 24; d > 0; d -= 3) flat(box(x - 25 - d, 258 - d, 50 + d * 2, 168 + d * 2, 25 + d), P2.rgba(eye, .085)); flat(box(x - 25, 258, 50, 168, 25), eye); flat(box(x - 13, 270, 26, 144, 13), core); }
  g.restore();
}, { w: 2.4, h: 3.1, res: 150, finish: false, layer: { depth: .3 }, name: 'robot-' + eye });

const ease = k => k * k * (3 - 2 * k);
export class Crew {
  constructor(forest) { Object.assign(this, { forest, on: new Map(), leaving: [], want: [], pads: new Map() }); forest.H.onStep((t, dt) => dt && this.step(dt)); }
  // 有人正在出門、回家，或正在站起來
  moving() { return this.leaving.length > 0 || [...this.on.values()].some(m => m.path.length || m.wait > 0 || m.hold > 0 || m.up < 1) || [...this.pads.values()].some(p => p.out || p.up < 1); }

  // 每一片站哪裡：樹的前面（整座森林正面看過來的那一側）。釘在地上，轉視角時不會跟著鏡頭跑。看不出是哪棵樹的留在自己的小屋前
  spots() {
    const f = this.forest, count = {}, out = new Map(), taken = [];
    // 從想站的地方往外找，找到一塊放得下它、也夠它左右跳的空地
    const put = (id, r, want, kid, wait) => {
      const half = WIDE * (kid ? KID : 1) + (kid ? .32 : .5) + .06, seg = (x, z) => ({ ax: x - half, az: z, bx: x + half, bz: z, y0: .1, y1: kid ? 1.8 : 3.1 }), ok = (x, z) => { const s = seg(x, z); return !f.room.hit(s, .34) && !taken.some(o => f.room.near(o, s, .6)); };
      let best = null; for (const [a, b] of RINGS) { const x = want.x + a, z = want.z + b; if (ok(x, z)) { best = { x, z }; break; } } if (!best) { if (kid) return; best = want; } taken.push(seg(best.x, best.z)); out.set(id, { r, kid, wait, ...best });
    };
    const jobs = this.want.slice(0, MOST).map(r => {
      const t = r.project && f.trees.find(t => t.id === r.project), key = t?.id || 'home/' + r.who, n = count[key] = (count[key] ?? -1) + 1, first = t ? this.open(t) : 1, side = n % 2 ? -first : first; let at;
      if (t) at = { x: t.x + side * (Math.min(2.6, Math.max(1.3, t.wide * .4 + .6)) + (n >> 1) * 1.5), z: t.z + (t.body < 3 ? 1.2 : 2.6) };
      else { const h = this.home(r.who); at = { x: h.x - 1.6 - (n % 3) * 2.6, z: h.z + 1.6 + (n % 2) * .6 }; }
      put(r.id, r, at, false, 0); return [r, side];
    });
    for (const [r, side] of jobs) { const at = out.get(r.id); if (at) for (let i = 0; i < Math.min(KIDS, r.kids || 0); i++) { const [a, b] = AROUND[i]; put(`${r.id}/${i}`, r, { x: at.x + a * side, z: at.z + b }, true, 0); } }
    this.taken = taken; return out;
  }
  home(who) { return this.forest.plan.homes.find(h => h.who === who) || this.forest.plan.homes[0]; }
  // 哪一側比較空：前面有別的樹擋著，就先站另一側
  open(t) { const room = s => Math.min(9, ...this.forest.trees.filter(o => o !== t && o.z > t.z + 1 && o.z < t.z + 8 && o.body > 2.5).map(o => Math.abs(o.x - t.x - s * 2))); return room(1) >= room(-1) ? 1 : -1; }
  set(want) { const first = !this.met; this.met = true; this.want = want; this.sync(first); }

  // 對照誰該在哪裡。here：剛打開網頁或整座重排時直接就位，不從小屋重走一遍；其餘的走過去，收工的走回小屋
  sync(here = false) {
    const t0 = performance.now(), f = this.forest; if (!f.plan || !f.road) return; here ||= f.still.matches; const before = this.taken || [], spots = this.spots(), after = this.taken; this.taken = [...after, ...before]; let moved = false; const go = [];
    for (const [id, m] of this.on) if (!spots.has(id)) { this.on.delete(id); this.leaving.push(m); m.out = true; m.path = this.route(m, 'in'); m.wait = 0; go.push(m); moved = true; }
    for (const [id, s] of spots) {
      let m = this.on.get(id); if (m) { m.r = s.r; if (m.x === s.x && m.z === s.z && !here) continue; }
      else { const k = this.leaving.findIndex(m => m.id === id); m = k >= 0 ? this.leaving.splice(k, 1)[0] : null; }   // 走到一半又開工：掉頭
      const born = !m; if (born) { const h = this.home(s.r.who); m = this.make(id, s, [h.door[0], h.z - 1.8]); }
      Object.assign(m, { r: s.r, x: s.x, z: s.z, out: false }); this.on.set(id, m); moved = true;
      if (here) Object.assign(m, { px: s.x, pz: s.z, path: [], up: 1, wait: 0, hold: 0, trip: { t0: -1, pts: [[s.x, s.z]], at: [0] } }); else { m.path = this.route(m, 'out'); m.born = born; go.push(m); }
    }
    for (const m of go) m.trip = { t0: 1e9, pts: [[m.px + m.dx, m.pz + m.dz]], at: [0], born: m.born };
    go.sort((a, b) => a.out && b.out ? a.pz - b.pz : 0); let left = go; for (let n = -1; left.length && left.length !== n;) { n = left.length; left = left.filter(m => !this.schedule(m)); }   // 被圍住的先等別人走開，再輪到它
    for (const m of left) this.appear(m); this.taken = after; this.ms = Math.round(performance.now() - t0);
    if (here) { for (const m of this.leaving) this.drop(m); this.leaving = []; }
    this.ground(here); if (f.still.matches) this.step(0);
    const near = [...this.on.values()].filter(m => m.r.project && !m.kid); for (const h of f.dress) if (h.name !== 'cat') h.group.visible = !near.some(m => h.z > m.z && h.z - m.z < 3.4 && Math.abs(h.x - m.x) < 2.4);   // 正前方會擋住它們的草叢先收起來
    if (moved) f.wake();
  }
  // 走路：把地面切成小格，繞開樹、草叢、牌子、貓和別的機器人，找最短的路；走在路上比較省力，去程靠右、回程靠左
  route(m, way) {
    const f = this.forest, h = this.home(m.r.who), door = [h.door[0], h.z + 1.2], inside = [h.door[0], h.z - 1.8], out = way === 'out', from = m.pz < h.z + .8 ? door : [m.px + m.dx, m.pz + m.dz], to = out ? [m.x, m.z] : door;
    // 先找完全空的路；沒有就請擋路的小草叢收掉；還是沒有就不走了，直接在那裡站起來或折下去，絕不穿過別的紙
    for (const soft of [false, true]) { const mid = this.walk(from, to, m.kid, out ? 1 : -1, [m.x, m.z], 1, soft); if (!mid) continue; if (soft) this.clear([from, ...mid, to], m.kid); m.fade = false; return [...(from === door ? [door] : []), ...mid, to, ...(out ? [] : [inside])]; }
    m.fade = true; if (out) { m.px = m.x; m.pz = m.z; m.dx = m.dz = 0; m.up = 0; } return [];
  }
  // 時刻表：大家走得一樣快，所以整段路幾秒在哪裡算得出來。會撞到誰，就在原地（或屋裡）多等一下再出發
  schedule(m) {
    const now = this.clock || 0, pts = [[m.px + m.dx, m.pz + m.dz], ...m.path], at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / PACE);
    const w = m.kid ? WIDE * KID : WIDE, long = at[at.length - 1], all = [...this.on.values(), ...this.leaving].filter(o => o !== m && o.trip), hid = o => o.trip.born; let start = 0;
    const where = (o, t) => { const q = o.trip; if (t < q.t0) return hid(o) ? null : q.pts[0]; if (t >= q.t0 + q.at[q.at.length - 1]) return o.out ? null : q.pts[q.pts.length - 1]; const d = t - q.t0; let i = 1; while (q.at[i] < d) i++; const k = (d - q.at[i - 1]) / (q.at[i] - q.at[i - 1] || 1), a = q.pts[i - 1], b = q.pts[i]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    const clash = start => { for (let t = 0; t <= start + long + .3; t += .08) { const p = where(m, now + t); if (p) for (const o of all) { const q = where(o, now + t); if (q && Math.abs(p[1] - q[1]) < .5 && Math.abs(p[0] - q[0]) < w + o.w + .2) return true; } } return false; }, idle = m.trip;
    for (;; start += .15) { m.trip = { t0: now + start, pts, at, born: m.born }; if (!clash(start)) break; if (start > 20) { m.trip = idle; return false; } }
    if (m.born) m.wait = start; else m.hold = start; m.born = false; return true;
  }
  // 怎麼等都會撞到：不走了。開工的直接在樹旁邊站起來，收工的原地折下去
  appear(m) { m.path = []; m.fade = true; m.wait = m.hold = 0; m.born = false; if (!m.out) { m.px = m.x; m.pz = m.z; m.dx = m.dz = 0; m.up = 0; } m.trip = { t0: this.clock || 0, pts: [[m.px, m.pz]], at: [0], born: false }; }
  clear(path, kid) {
    const f = this.forest, w = WIDE * (kid ? KID : 1) + .1, on = path.slice(1).flatMap((b, i) => { const a = path[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .3) || 1; return Array.from({ length: n + 1 }, (_, k) => { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; return { ax: x - w, az: z, bx: x + w, bz: z, y0: .1, y1: 3.1 }; }); });
    f.dress = f.dress.filter(h => { if (h.name === 'cat' || h.name === 'hill' || !h.segs.some(g => on.some(o => f.room.near(g, o, .42)))) return true; f.room.remove(h.key); f.fall(h); return false; });
  }
  // 這一格站不站得下（大機器人和小的各記一份，場景有變才重算）
  open2(i, j, kid, soft) {
    const room = this.forest.room; if (this.seen !== room.version || this.roomIs !== room) { this.seen = room.version; this.roomIs = room; this.maps = [0, 1, 2, 3].map(() => new Map()); this.lane = new Map(); }
    const map = this.maps[(kid ? 1 : 0) + (soft ? 2 : 0)], k = i * 4096 + j; let v = map.get(k); if (v === undefined) { const w = WIDE * (kid ? KID : 1) + .1, x = i * GRID, z = j * GRID; v = !room.hit({ ax: x - w, az: z, bx: x + w, bz: z, y0: .1, y1: kid ? 1.8 : 3.1 }, .42, soft ? SOFT : null); map.set(k, v); } return v;
  }
  walk(from, to, kid, keep, own, near, soft) {
    const f = this.forest, G = GRID, a = [Math.round(from[0] / G), Math.round(from[1] / G)], b = [Math.round(to[0] / G), Math.round(to[1] / G)], id = (i, j) => (i + 2048) * 4096 + j + 2048, cost = new Map(), back = new Map(), heap = [], zs = f.plan.zones, X = Math.max(...zs.map(z => z.x1)) + 5, Z0 = f.gate - 3.5, Z1 = Math.max(...zs.map(z => z.z1)) + 5;
    const push = (n, p) => { let i = heap.length; heap.push([n, p]); while (i) { const q = (i - 1) >> 1; if (heap[q][1] <= heap[i][1]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } }, pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = i * 2 + 1; if (l >= heap.length) break; if (l + 1 < heap.length && heap[l + 1][1] < heap[l][1]) l++; if (heap[i][1] <= heap[l][1]) break; [heap[i], heap[l]] = [heap[l], heap[i]]; i = l; } } return top[0]; };
    const far = (i, j) => Math.hypot(i - b[0], j - b[1]) * .8, busy = (x, z) => this.taken?.some(o => !(own && Math.abs((o.ax + o.bx) / 2 - own[0]) < .01 && Math.abs(o.az - own[1]) < .01) && Math.abs(o.az - z) < .5 && x > o.ax - .8 && x < o.bx + .8), road = z => (this.lane ||= new Map()).get(Math.round(z)) ?? (this.lane.set(Math.round(z), f.road.reduce((p, q) => Math.abs(q[1] - z) < Math.abs(p[1] - z) ? q : p)[0]), this.lane.get(Math.round(z)));
    cost.set(id(...a), 0); push(a, 0); let end = null;
    for (let n = 0; heap.length && n < 40000; n++) { const [i, j] = pop(), here = cost.get(id(i, j)); if (i === b[0] && j === b[1]) { end = [i, j]; break; }
      for (let di = -1; di < 2; di++) for (let dj = -1; dj < 2; dj++) { if (!di && !dj) continue; const p = i + di, q = j + dj, x = p * G, z = q * G; if (Math.abs(x) > X || z < Z0 || z > Z1) continue; const last = Math.abs(p - b[0]) + Math.abs(q - b[1]) < near; if (!last && !this.open2(p, q, kid, soft)) continue;
        const d = x - road(z), on = Math.abs(d) < 1.5 && z > f.gate, c = here + Math.hypot(di, dj) * (on ? (d * keep > 0 ? .8 : 1) : 1.35) + (busy(x, z) ? 40 : 0), k = id(p, q); if (c < (cost.get(k) ?? 1e9)) { cost.set(k, c); back.set(k, [i, j]); push([p, q], c + far(p, q)); } } }
    if (!end) return null; const path = []; for (let q = end; q; q = back.get(id(...q))) path.push([q[0] * G, q[1] * G]); path.reverse(); return path.slice(1, -1).filter((p, i, all) => !i || i === all.length - 1 || (all[i + 1][0] - p[0]) !== (p[0] - all[i - 1][0]) || (all[i + 1][1] - p[1]) !== (p[1] - all[i - 1][1]));   // 同一個方向的合併成一段
  }
  make(id, { r, kid }, [px, pz]) {
    const { pts, mats } = this.print(r.who), node = makeCard(pts, { materials: mats, thickness: .09 }), shadow = this.shadow(); this.forest.H.scene.add(node, shadow);
    const rnd = P2.rng([...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 99991, 7));
    return { id, r, kid, px, pz, node, shadow, rnd, wait: 0, hold: 0, w: WIDE * (kid ? KID : 1), path: [], up: 0, size: SIZE * (kid ? KID : 1), roam: kid ? .32 : .5, dx: 0, dz: 0, tx: 0, tz: 0, rest: rnd() * .6, ph: 0, face: 1, flip: 1, yaw: 0, skew: (rnd() - .5) * .16 };
  }
  // 印一次、大家共用。紙邊比樹窄：機器人小，照樹的寬度會把耳朵和手的顏色蓋掉
  print(who) { const all = this.forest.prints, key = 'crew/' + who; if (!all.has(key)) { const [pts, paint] = robot(EYES[who]); all.set(key, { pts, mats: makeCard(pts, { paint, paper: this.forest.H.paper, thickness: .08, edgeWidth: .022, pxPerUnit: 110, effects: 1, back: 'mirror' }).material }); } return all.get(key); }
  // 腳下的影子：平貼地面，跳起來時變小變淡，看得出它踩在地上
  shadow() {
    const T = this.forest.H.THREE; if (!this.blot) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; const f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(66,46,24,.9)'); f.addColorStop(.5, 'rgba(66,46,24,.62)'); f.addColorStop(1, 'rgba(74,53,30,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); this.blot = { map: new T.CanvasTexture(c), geo: new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) }; }
    return new T.Mesh(this.blot.geo, new T.MeshBasicMaterial({ map: this.blot.map, transparent: true, depthWrite: false }));
  }
  drop(m) { m.node.removeFromParent(); m.node.geometry.dispose(); m.shadow.removeFromParent(); m.shadow.material.dispose(); }

  // ---- 施工中的樹：腳下鋪一張撕下來的色紙，橘＝Claude、藍＝Codex，兩個都在就各半 ----
  ground(here) {
    const f = this.forest, on = new Map(); for (const r of this.want.slice(0, MOST)) { const t = r.project && f.trees.find(t => t.id === r.project); if (t) on.set(t.id, { t, who: new Set([...on.get(t.id)?.who || [], r.who]) }); }
    for (const [id, p] of this.pads) { const w = on.get(id), key = w && [...w.who].sort().join('+'); if (key === p.key && p.t.x === w.t.x && p.t.z === w.t.z) { p.out = false; on.delete(id); } else { p.out = true; if (here || w) { this.lift(p); this.pads.delete(id); } } }
    for (const [id, { t, who }] of on) {
      const T = f.H.THREE, key = [...who].sort().join('+'), [rx, rz, dz] = t.p.kind === 'great' ? [4.9, 3.7, .8] : t.body < 3 ? [2.1, 1.75, .5] : [3.15, 2.6, .7], node = new T.Mesh(this.blot?.geo || (this.shadow(), this.blot.geo), new T.MeshLambertMaterial({ map: this.sheet(key), transparent: true, depthWrite: false }));
      node.receiveShadow = true; node.position.set(t.x, .04, t.z + dz); node.renderOrder = -1; f.H.scene.add(node); this.pads.set(id, { key, t, node, rx, rz, up: here ? 1 : 0 });
    }
    f.wake();
  }
  lift(p) { p.node.removeFromParent(); p.node.material.dispose(); }
  sheet(key) {
    const all = this.sheets ||= new Map(); if (all.has(key)) return all.get(key);
    const T = this.forest.H.THREE, S = 512, c = document.createElement('canvas'), g = c.getContext('2d'), r = P2.rng(key.length * 7), who = key.split('+'), a0 = r() * 6; c.width = c.height = S;
    const torn = (k, n) => { g.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2, q = S / 2 * k * (1 + .018 * Math.sin(a * 5 + a0) + .012 * Math.sin(a * 13 + n) + (r() - .5) * .012); g.lineTo(S / 2 + Math.cos(a) * q, S / 2 + Math.sin(a) * q); } g.closePath(); };
    torn(.96, 1); g.fillStyle = '#fbf1d8'; g.fill();                                              // 撕開的白邊
    const half = (k, color) => { for (const [i, w] of who.entries()) { g.save(); torn(k, 2); g.clip(); g.fillStyle = color(PAD[w]); g.fillRect(who.length > 1 && i ? S / 2 : 0, 0, who.length > 1 ? S / 2 + 1 : S, S); g.restore(); } };
    half(.9, x => x); half(.66, x => P2.mix(x, '#fff3d6', .42));
    for (let i = 0; i < 900; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * S * .44; g.fillStyle = r() < .5 ? 'rgba(255,255,255,.10)' : 'rgba(80,45,15,.08)'; g.beginPath(); g.ellipse(S / 2 + Math.cos(a) * q, S / 2 + Math.sin(a) * q, 1 + r() * 6, 1 + r() * 2, r() * 3, 0, 7); g.fill(); }
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; all.set(key, map); return map;
  }

  // 跟 critter 同一套：選一個附近的點，一步一跳過去，歇一下再換；翻面時跳過最窄的那一瞬間，不會看到紙邊
  hop(m, dt) {
    const tall = m.size * 3, step = tall * .3;
    if (m.rest > 0) { m.rest -= dt; m.ph = 0; if (m.rest <= 0) { const far = m.roam * (.6 + m.rnd() * .4); m.tx = (m.dx > 0 ? -1 : 1) * far; m.tz = (m.rnd() - .5) * .12; } }
    else { const a = m.tx - m.dx, b = m.tz - m.dz, d = Math.hypot(a, b), go = Math.min(d, tall * .62 * dt); if (d < .03) m.rest = .25 + m.rnd() * 1.1; else { m.dx += a / d * go; m.dz += b / d * go; m.face = Math.sign(a) || m.face; m.ph += go / step * Math.PI; } }
    return [tall * .11 * Math.abs(Math.sin(m.ph)), .1 * Math.sin(m.ph)];
  }
  // 趕路：沿著路線一路跳過去。大家一樣快，才不會後面的穿過前面的
  travel(m, dt) {
    const tall = m.size * 3; if (m.dx || m.dz) { m.px += m.dx; m.pz += m.dz; m.dx = m.dz = 0; } if (m.hold > 0) { m.hold -= dt; return [0, 0]; }
    let go = PACE * dt; while (go > 0 && m.path.length) { const [x, z] = m.path[0], a = x - m.px, b = z - m.pz, d = Math.hypot(a, b); if (d <= go) { m.px = x; m.pz = z; m.path.shift(); go -= d; } else { m.px += a / d * go; m.pz += b / d * go; if (Math.abs(a) > .3) m.face = Math.sign(a); go = 0; } }
    m.ph += dt * Math.PI * 3.4; if (!m.path.length) { m.rest = .2 + m.rnd() * .5; }
    return [tall * .15 * Math.abs(Math.sin(m.ph)), .11 * Math.sin(m.ph)];
  }
  // 這一格全部落地站好：接下來畫面要停很久，不能停在半空中
  land() { for (const m of this.on.values()) { m.rest = 1; m.flip = m.face; } }
  step(dt) {
    const f = this.forest, still = f.still.matches, cam = f.front; this.clock = (this.clock || 0) + dt;
    for (const [id, p] of this.pads) { p.up = still ? (p.out ? 0 : 1) : Math.max(0, Math.min(1, p.up + (p.out ? -1 : 1) * dt / .5)); const k = Math.max(.01, ease(p.up)); p.node.scale.set(p.rx * 2 * k, 1, p.rz * 2 * k); if (p.out && !p.up) { this.lift(p); this.pads.delete(id); } }
    if (!this.on.size && !this.leaving.length) return;
    for (const m of [...this.on.values(), ...this.leaving]) {
      if (m.wait > 0) { m.wait -= dt; m.node.visible = m.shadow.visible = false; continue; } m.node.visible = m.shadow.visible = true;
      const gone = m.out && !m.path.length; m.up = gone ? (m.fade ? Math.max(0, m.up - dt / .35) : 0) : Math.min(1, m.up + dt / .35); if (gone && !m.up) { m.node.visible = m.shadow.visible = false; continue; } const pop = still ? 1 : ease(m.up), [y, rock] = still ? [0, 0] : m.path.length ? this.travel(m, dt) : this.hop(m, dt), x = m.px + m.dx, z = m.pz + m.dz, air = 1 - y / m.size * .9;
      m.flip += (m.face - m.flip) * (1 - Math.exp(-11 * dt)); if (Math.abs(m.flip) < .3) m.flip = m.face * .3;
      m.yaw = Math.atan2(cam.x - x, cam.z + cam.dist * .68 - z) * .5 + m.skew;
      m.at = [x, z]; m.node.position.set(x, y, z); m.node.rotation.set((pop - 1) * 62 * RAD, m.yaw, rock, 'YXZ'); m.node.scale.set(m.size * m.flip, m.size * TALL * Math.max(.02, pop), m.size);
      m.shadow.position.set(x, .06, z); m.shadow.rotation.y = m.yaw; m.shadow.scale.set(m.size * 2.5 * air * pop + .01, 1, m.size * 1.4 * air * pop + .01); m.shadow.material.opacity = air * pop;
    }
    this.leaving = this.leaving.filter(m => m.up > 0 || m.path.length || m.wait > 0 || this.drop(m));
  }
}
