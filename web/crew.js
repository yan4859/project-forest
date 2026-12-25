// 施工隊：Agent 正在做哪個專案，那棵樹旁邊就有一個白色紙機器人跳來跳去；它開了幾個子 agent，旁邊就多幾個小機器人。
// 誰在哪裡由 tools/crew.py 回報（POST /api/work），這裡只管畫。眼睛橘色＝Claude，藍色＝Codex；看不出是哪棵樹的在路口。
// 動作照 papercraft 配角的做法（paper-life.js 的 critter）：單片紙一步一跳、左右搖、翻面轉身，手腳不另外做關節。
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard } from 'papercraft/lib/paperkit-3d.js';

const RAD = Math.PI / 180, MOST = 14, KIDS = 8, SIZE = .64, KID = .56;          // 圖高 3 → 站起來約 1.9：大樹 5.7、結果 6.5，差不多是人跟果樹
const TILT = -20 * RAD;                                                                       // 鏡頭從上往下看，稍微後仰臉才不會被壓扁
const AROUND = [[1.4, .3], [-1.4, .3], [.72, 1.25], [-.72, 1.25], [2.2, .9], [-2.2, .9], [1.6, 1.7], [-1.6, 1.7]];   // 小機器人圍在兩旁和前面，不擋住大的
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
  constructor(forest) { Object.assign(this, { forest, on: new Map(), leaving: [], want: [] }); forest.H.onStep((t, dt) => this.step(dt)); }

  // 每一片站哪裡。u、v 是相對於鏡頭的「往右、往前」：永遠在樹靠近看的人那一側，不會被自己的樹擋住
  spots() {
    const f = this.forest, count = {}, z1 = Math.max(...f.plan.zones.map(z => z.z1)), out = new Map(), put = (id, r, at, kid) => out.set(id, { r, kid, ...at });
    for (const r of this.want.slice(0, MOST)) {
      const t = r.project && f.trees.find(t => t.id === r.project), n = count[t?.id || ''] = (count[t?.id || ''] ?? -1) + 1, first = t ? this.open(t) : 1, side = n % 2 ? -first : first; let at;
      if (t) at = { x: t.x, z: t.z, u: side * (Math.min(2.6, Math.max(1.3, t.wide * .4 + .6)) + (n >> 1) * 1.5), v: t.body < 3 ? 1 : 2.35 };
      else { const z = z1 + .6 - n * 2.2, q = f.road.reduce((a, b) => Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a); at = { x: q[0], z, u: 0, v: 0 }; }
      put(r.id, r, at, false); for (let i = 0; i < Math.min(KIDS, r.kids || 0); i++) { const [a, b] = AROUND[i]; put(`${r.id}/${i}`, r, { ...at, u: at.u + a * side, v: at.v + b }, true); }
    }
    return out;
  }
  // 哪一側比較空：前面有別的樹擋著，就先站另一側
  open(t) { const room = s => Math.min(9, ...this.forest.trees.filter(o => o !== t && o.z > t.z + 1 && o.z < t.z + 8 && o.body > 2.5).map(o => Math.abs(o.x - t.x - s * 2))); return room(1) >= room(-1) ? 1 : -1; }
  set(want) { this.want = want; this.sync(); }
  sync() {
    const f = this.forest; if (!f.plan || !f.road) return; const spots = this.spots(); let moved = false;
    for (const [id, m] of this.on) { const s = spots.get(id); if (s && s.x === m.x && s.z === m.z && s.u === m.u && s.v === m.v) { m.r = s.r; spots.delete(id); continue; } this.on.delete(id); this.leaving.push(m); m.out = true; moved = true; }
    for (const [id, s] of spots) { this.on.set(id, this.make(id, s)); moved = true; }
    if (f.still.matches) { for (const m of this.leaving) this.drop(m); this.leaving = []; for (const m of this.on.values()) m.up = 1; this.step(0); }
    const near = [...this.on.values()].filter(m => m.r.project && !m.kid); for (const h of f.dress) if (h.name !== 'cat') h.group.visible = !near.some(m => Math.hypot(h.x - m.x, h.z - m.z) < 3.8);   // 工地旁邊的草叢先收起來，不擋住它們
    if (moved) f.wake();
  }
  make(id, { r, kid, x, z, u, v }) {
    const { pts, mats } = this.print(r.who), node = makeCard(pts, { materials: mats, thickness: .09 }); this.forest.H.scene.add(node);
    const rnd = P2.rng([...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 99991, 7));
    return { r, kid, x, z, u, v, node, rnd, up: 0, size: SIZE * (kid ? KID : 1), roam: kid ? .32 : .5, du: 0, dv: 0, tu: 0, tv: 0, rest: rnd() * .6, ph: 0, face: 1, flip: 1 };
  }
  // 印一次、大家共用。紙邊比樹窄：機器人小，照樹的寬度會把耳朵和手的顏色蓋掉
  print(who) { const all = this.forest.prints, key = 'crew/' + who; if (!all.has(key)) { const [pts, paint] = robot(EYES[who]); all.set(key, { pts, mats: makeCard(pts, { paint, paper: this.forest.H.paper, thickness: .08, edgeWidth: .022, pxPerUnit: 110, effects: 1, back: 'mirror' }).material }); } return all.get(key); }
  drop(m) { m.node.removeFromParent(); m.node.geometry.dispose(); }

  // 跟 critter 同一套：選一個附近的點，一步一跳過去，歇一下再換；翻面時跳過最窄的那一瞬間，不會看到紙邊
  hop(m, dt) {
    const tall = m.size * 3, step = tall * .3;
    if (m.rest > 0) { m.rest -= dt; m.ph = 0; if (m.rest <= 0) { const far = m.roam * (.6 + m.rnd() * .4); m.tu = (m.du > 0 ? -1 : 1) * far; m.tv = (m.rnd() - .5) * m.roam * .5; } }
    else { const a = m.tu - m.du, b = m.tv - m.dv, d = Math.hypot(a, b), go = Math.min(d, tall * .62 * dt); if (d < .03) m.rest = .25 + m.rnd() * 1.1; else { m.du += a / d * go; m.dv += b / d * go; m.face = Math.sign(a) || m.face; m.ph += go / step * Math.PI; } }
    m.flip += (m.face - m.flip) * (1 - Math.exp(-11 * dt)); if (Math.abs(m.flip) < .3) m.flip = m.face * .3;
    return [tall * .11 * Math.abs(Math.sin(m.ph)), .1 * Math.sin(m.ph)];
  }
  step(dt) {
    if (!this.on.size && !this.leaving.length) return;
    const yaw = this.forest.cam.yaw * RAD, c = Math.cos(yaw), s = Math.sin(yaw), still = this.forest.still.matches;
    for (const m of [...this.on.values(), ...this.leaving]) {
      m.up = Math.max(0, Math.min(1, m.up + (m.out ? -1 : 1) * dt / .45)); const pop = still ? 1 : ease(m.up), [y, rock] = still ? [0, 0] : this.hop(m, dt), u = m.u + m.du, v = m.v + m.dv, x = m.x + u * c + v * s, z = m.z - u * s + v * c;
      m.at = [x, z]; m.node.position.set(x, y, z); m.node.rotation.set(TILT + (1 - pop) * -62 * RAD, yaw, rock, 'YXZ'); m.node.scale.set(m.size * m.flip, m.size * 1.1 * Math.max(.02, pop), m.size);   // 永遠面向鏡頭：眼睛是認人的地方
    }
    this.leaving = this.leaving.filter(m => m.up > 0 || this.drop(m));
  }
}
