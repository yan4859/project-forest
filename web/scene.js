// 專案森林的立體紙雕畫面。骨架、紙、燈光、鏡頭、鉸鏈都用 xikhar/papercraft（MIT，原檔在 vendor/papercraft，不改），
// 這裡只決定「哪個專案是哪種紙片、站在哪裡、鏡頭看哪裡」。
import { Vector3 } from 'three';
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, crossCard } from 'papercraft/lib/paperkit-3d.js';
import { PaperSound } from 'papercraft/lib/paper-sound.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import * as EX from 'papercraft/examples/countryside.js';
import { createHarness } from 'papercraft/harness.js';
import { Crew } from './crew.js';
import { homes, corners, house, meter, meterAt, meterSize, ROOM } from './home.js';
import { Room, line } from './room.js';
import { place as placeSigns, build as buildSign } from './signs.js';

const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const D = P2.draw2, { mix, shade } = P2, PITCH = 47, RAD = Math.PI / 180, UP = new Vector3(0, 1, 0), TREE = [6, 6], SEED = [4, 3.8];         // 一棵樹、一顆種子各占多大一格
const C = { ground: '#cfd8b4', ink: '#4a3524', trunk: '#93683f', path: '#eee0bf', stone: '#aba692', soil: '#a67c52', snow: '#eef4fa', water: '#2f93cc', can: '#4f8f63', fruit: '#cf4a34', leaf: '#f0b91f' };
const ZONE = { '家裡': '#efd9a8', '軟體': '#b7d096', '裝置': '#a9cdb6', '研究': '#bcd0d2', '學習': '#e6d98f', '構想': '#e2c49a' };
const COLUMNS = [['家裡', '軟體', '學習'], ['裝置', '研究', '構想']];                          // 左右兩欄，後面到前面；矮的種子放最前面
const SPECIES = { '裝置': 'pine', '軟體': 'apple', '研究': 'ash', '學習': 'pomelo', '家裡': 'apple', '構想': 'apple' };
const LEAF = { pine: '#5fa183', apple: '#93c062', ash: '#7fbba4', pomelo: '#bfc85a' }, WIDTH = { apple: .82, ash: .66, pomelo: .9 };
const TALL = { sapling: 4.2, tree: 5.7, fruiting: 6.5 };
const CALM = 20000, BEAT = 200, HOPS = 8, EVERY = 50;

// 夜晚照 papercraft 的月光，但補亮一點：這裡的樹是拿來看狀態的
const NIGHT = { key: '#d5defa', ki: 2.1, fill: '#93a5dc', fi: 1.5, sky: '#7d93d8', skyG: '#4a4a68', si: 1.5, leak: '#26368a', wrap: .5, glow: 1.5,
  post: { exposure: .92, tint: [.98, .99, 1.03], saturation: .9, haze: '#1a2550', hazeStart: 45, hazeEnd: 130, hazeAmount: .7, vignette: .1, vignetteColor: '#0a0c24', shadowTint: '#1c2658', shadowLift: .05 } };
// 紙聲預設關：原本一碰畫面就會出聲
let soundOn = false, sound = null; const unlock = PaperSound.prototype.unlock;
PaperSound.prototype.unlock = function () { sound = this; return soundOn ? unlock.call(this) : null; };

// ---- 印在紙片上的圖。每一種只印一次，重複使用 ----
const snowy = paint => P => { paint(P); const { box, r } = P, y = box.y1 - box.h * .36, n = 6;
  P.layer(g => { g.beginPath(); g.moveTo(box.x0 - 1, box.y1 + 1); g.lineTo(box.x0 - 1, y); for (let i = 0; i < n; i++) { const x = box.x0 + box.w * (i + 1) / n; g.quadraticCurveTo(x - box.w / n / 2, y - box.h * (.06 + r() * .1), x, y + box.h * .03 * (r() - .3)); } g.lineTo(box.x1 + 1, box.y1 + 1); g.closePath(); g.fill(); }, C.snow, { lip: .4 }); };
const mound = (r, w, h, lobes, depth) => P2.roughen(P2.shape.mound(r, { w, h, lobes, depth }), r);
const soil = (g, w, h) => { g.beginPath(); g.moveTo(-w, 0); g.bezierCurveTo(-w * .8, h * 1.25, w * .8, h * 1.25, w, 0); g.closePath(); g.fill(); };
const PIECES = {
  sprout: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#6f9a4c'); D.rect(g, -.1, .1, .2, 1.3, .05); g.fillStyle = ink('#a3cb68'); P2.fillLeaf(g, 0, 1.15, 1.25, .55, .36); g.fillStyle = ink('#8dba58'); P2.fillLeaf(g, 0, 1.2, 1.25, Math.PI - .5, .36); g.fillStyle = ink('#bddc83'); P2.fillLeaf(g, 0, 1.25, 1, 1.5, .34);
    g.fillStyle = ink(C.soil); soil(g, .95, .36);
  }, { w: 3, h: 2.7, name: 'sprout' }),
  seed: () => P2.drawnPiece((g, ink) => {                                                     // 一顆半埋在土裡的橡實
    g.fillStyle = ink('#d99b4a'); g.beginPath(); g.moveTo(-.55, 1.15); g.bezierCurveTo(-.6, .3, -.2, .1, 0, 0); g.bezierCurveTo(.2, .1, .6, .3, .55, 1.15); g.fill(); g.fillStyle = ink('#f3cd8c', 'print'); D.ell(g, -.24, .8, .09, .26, .08);
    g.fillStyle = ink('#6b4a2e'); D.rect(g, -.07, 1.5, .14, .32, .04); g.fillStyle = ink('#8d6540'); g.beginPath(); g.ellipse(0, 1.12, .7, .5, 0, 0, Math.PI); g.fill(); g.fillStyle = ink('#6b4a2e', 'print'); for (const [x, y] of [[-.4, 1.25], [-.13, 1.25], [.14, 1.25], [.41, 1.25], [-.26, 1.42], [0, 1.42], [.26, 1.42]]) D.ell(g, x, y, .055, .055);
    g.fillStyle = ink(C.soil); soil(g, .98, .42); g.fillStyle = ink(shade(C.soil, -.25), 'print'); for (const [x, y] of [[-.6, .12], [.25, .2], [.6, .1], [-.15, .26]]) D.ell(g, x, y, .08, .05);
  }, { w: 2.4, h: 2, name: 'seed' }),
  stump: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#8a5f3c'); D.poly(g, [[-1.05, 0], [1.05, 0], [.78, .4], [.74, 1.15], [-.74, 1.15], [-.78, .4]]); g.fillStyle = ink('#6f4a2d', 'print'); for (const x of [-.45, 0, .4]) D.rect(g, x, .1, .07, .8);
    g.fillStyle = ink('#e2c391'); D.ell(g, 0, 1.18, .78, .26); g.fillStyle = ink('#b98f5c', 'print'); D.ell(g, 0, 1.18, .5, .15); g.fillStyle = ink('#e2c391', 'print'); D.ell(g, 0, 1.18, .36, .09);
  }, { w: 2.3, h: 1.6, name: 'stump' }),
  apple: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#6b4327'); D.rect(g, -.04, .72, .09, .26); g.fillStyle = ink(C.fruit); D.ell(g, -.17, .42, .3, .4); D.ell(g, .17, .42, .3, .4);
    g.fillStyle = ink('#6f9a48'); P2.fillLeaf(g, .02, .84, .4, .35, .32); g.fillStyle = ink('#f3a58c', 'print'); D.ell(g, -.24, .56, .08, .13, .3);
  }, { w: 1.1, h: 1.15, name: 'apple' }),
  yellow: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.leaf); P2.fillLeaf(g, 0, .06, 1.3, Math.PI / 2, .36); g.fillStyle = ink('#a8700f', 'print'); D.rect(g, -.03, 0, .06, 1.1); for (const y of [.4, .62, .84]) D.poly(g, [[0, y], [.24, y + .16], [.24, y + .21], [0, y + .06], [-.24, y + .21], [-.24, y + .16]]);
  }, { w: 1.1, h: 1.45, name: 'yellow' }),
  drop: () => P2.drawnPiece((g, ink) => {
    const drop = (k, y) => { y += .05; g.beginPath(); g.moveTo(0, y + 2.25 * k); g.bezierCurveTo(.25 * k, y + 1.6 * k, .82 * k, y + 1.25 * k, .82 * k, y + .76 * k); g.arc(0, y + .78 * k, .82 * k, 0, Math.PI, true); g.bezierCurveTo(-.82 * k, y + 1.25 * k, -.25 * k, y + 1.6 * k, 0, y + 2.25 * k); g.fill(); };
    g.fillStyle = ink(C.water); drop(1, 0); g.fillStyle = ink('#7cc4ea'); drop(.68, .2); g.fillStyle = ink('#d9eef5', 'print'); D.ell(g, -.28, .72, .1, .24, -.2);
  }, { w: 2, h: 2.6, name: 'drop' }),
  can: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(shade(C.can, -.2)); D.poly(g, [[.55, .3], [.78, .42], [1.5, 1.35], [1.32, 1.46], [.5, .8]]); D.poly(g, [[1.2, 1.36], [1.56, 1.12], [1.7, 1.3], [1.32, 1.58]]);
    g.beginPath(); g.ellipse(-.62, .82, .62, .58, 0, 0, 7); g.ellipse(-.62, .82, .4, .36, 0, 0, 7, true); g.fill('evenodd');
    g.fillStyle = ink(C.can); D.poly(g, [[-.75, 0], [.75, 0], [.62, 1.35], [-.62, 1.35]]); g.fillStyle = ink('#dfeccd', 'print'); D.rect(g, -.68, .3, 1.36, .1); D.rect(g, -.64, 1.02, 1.28, .1); g.fillStyle = ink('#8cc4de'); D.ell(g, 0, 1.36, .6, .13);
  }, { w: 3.5, h: 1.75, name: 'can' }),
  lantern: () => lantern(true), dark: () => lantern(false),
  stick: () => [P2.shape.rect(.2, 1), P => P.gradient('#a97c4e', '#8b6239', .3)],
  snowbank: r => [mound(r, 3.4, .8, 5, .1), P => { P.gradient('#fbfaf4', '#dfe5e6', .4); P.felt(.5); }],
  bush: r => [mound(r, 3.8, 2.1, 7, .16), EX.paintBush({ leaf: ['#a0be6c', '#8fb679', '#b6c26b'][Math.floor(r() * 3)], accents: ['#d9dd9a', '#6f9455'], berry: '#f3ead0' }, { bands: 2 })],
  flowers: r => [mound(r, 3.6, 1.4, 8, .22), EX.paintBush({ leaf: '#83a262' }, { bands: 0, flowers: true, motifs: false })],
  tuft: r => [mound(r, 2.2, 1.5, 7, .42), EX.paintBush({ leaf: ['#93a863', '#a7b06a', '#84a06c'][Math.floor(r() * 3)] }, { bands: 1, flowers: false, motifs: false })],
  rock: r => [mound(r, 2.7, 1.45, 4, .1), EX.paintRock({ stone: C.stone, ink: C.ink }, { moss: r() < .5 })],
  mushroom: () => [EX.props.mushroom(1.6), EX.paintMushroom()],
  hill: (r, k) => [P2.roughen(P2.shape.mound(r, { w: 11 - k * 1.8, h: 5.6 - k * 1.3, lobes: 3, depth: .05 }), r), EX.paintHill({ ground: shade('#a9b679', -.14 + k * .11), accent: '#f0e6c6', ink: C.ink })],
};
function lantern(lit) {
  const [pts, paint] = P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#6a4a30'); D.rect(g, -.03, 1.05, .06, .5); D.rect(g, -.26, .98, .52, .13, .03); g.fillStyle = ink(lit ? '#efa94a' : '#9b968a'); D.ell(g, 0, .58, .46, .46); g.fillStyle = ink('#6a4a30'); D.rect(g, -.22, .04, .44, .12, .03);
    g.fillStyle = ink(lit ? '#ffe0a0' : '#7f7b72', 'print'); for (const x of [-.24, 0, .24]) D.ell(g, x, .58, .05, .34);
  }, { w: 1.05, h: 1.6, name: 'lantern' });
  return [pts, lit ? P => { paint(P); P.glow(g => D.ell(g, 0, .58, .36, .38)); } : paint];
}

export class Forest {
  constructor(stage, { onPick, onFrame }) {
    Object.assign(this, { stage, onPick, onFrame, trees: [], zones: [], dress: [], cam: { x: 0, z: 0, dist: 66, near: 0, sx: 0, sy: 0, yaw: 0, pitch: PITCH }, yaw: 0, pitch: PITCH, at: null, free: false, quick: 0, pads: [0, 0, 0, 0], prints: new Map(), busy: 0, last: 0, awake: 0, speed: 1, hush: false, slow: 0, pace: 16, paced: 0, eased: 4000, retry: 0, hold: 60000 });
    this.still = matchMedia('(prefers-reduced-motion: reduce)'); this.dark = matchMedia('(prefers-color-scheme: dark)');
    this.dark.addEventListener('change', () => this.mood());
  }
  async load() { this.models = true; }

  // ---- 排位置：只看種下的順序，每一區由後往前排 ----
  // n：一欄放幾棵樹。直的螢幕排得窄而長，橫的排得寬
  arrange(projects, n) {
    const by = {}; for (const p of projects) (by[p.group] ||= []).push(p);
    const cols = COLUMNS.map(c => [...c]); for (const g in by) if (!COLUMNS.flat().includes(g)) cols[1].splice(-1, 0, g);
    const W = n * TREE[0], spots = [], zones = [];
    cols.forEach((names, side) => { let z = 0; const x0 = side ? 2 : -2 - W;
      for (const g of names) { const ps = by[g]; if (!ps) continue; ps.sort((a, b) => (b.kind === 'great') - (a.kind === 'great') || (a.created + a.id < b.created + b.id ? -1 : 1));
        const [cw, cd] = ps.every(p => p.stage === 'seed') ? SEED : TREE, k = Math.max(1, Math.floor(W / cw)), step = W / k, taken = new Set(); let cell = 0, end = 0;
        for (const p of ps) { const big = p.kind === 'great' ? Math.min(2, k) : 1; while (taken.has(cell)) cell++;
          const c = cell % k, row = Math.floor(cell / k), h = hash(p.id); for (let j = 0; j < (big > 1 ? 2 : 1); j++) for (let i = 0; i < big; i++) taken.add(cell + i + j * k);
          const shift = big > 1 || k < 2 ? 0 : (row % 2 ? .2 : -.2);                          // 前後兩排錯開，後面的樹才看得到
          spots.push({ p, x: x0 + (c + big / 2 + shift) * step + (h % 100 / 100 - .5) * .7, z: z + (row + (big > 1 ? 1.25 : .5)) * cd + (h % 77 / 77 - .5) * .6 }); end = Math.max(end, row + (big > 1 ? 2 : 1)); }
        zones.push({ name: g, x0, x1: x0 + W, z0: z, z1: z + end * cd }); z += end * cd + 3.4; } });
    const mid = Math.max(...zones.map(z => z.z1)) / 2; for (const s of spots) s.z -= mid; for (const z of zones) { z.z0 -= mid; z.z1 -= mid; }
    const back = Math.min(...zones.map(z => z.z0));
    return { n, spots, zones, homes: homes(back), points: corners(back, !!this.limits?.length).concat(spots.flatMap(({ p, x, z }) => { const t = p.kind === 'great' ? 11 : TALL[p.stage] || 1.6, w = t * .4; return [[x - w, 0, z + 1.6], [x + w, 0, z + 1.6], [x, t + (p.water === 'ok' ? 0 : 2.6), z]]; })) };
  }

  // ---- 鏡頭 ----
  lens() { if (this.H) return this.H.frame; const a = innerWidth / innerHeight, t = Math.tan(13 * Math.PI / 180), z = a < 1 ? Math.min(1 / a, 1.33 ** (Math.log(1 / a) / Math.log(16 / 9))) : 1; return { w: innerWidth, h: innerHeight, aspect: a, fovY: 2 * Math.atan(a < 1 ? t / a / z : t) * 180 / Math.PI }; }
  // 站多遠、看哪裡，才能把這些點剛好放進沒被面板蓋住的地方
  aim(points, least = 30, most = 400) {
    const { w, h, aspect, fovY } = this.lens(), [top, right, bottom, left] = this.pads, W = Math.max(160, w - left - right), Hh = Math.max(160, h - top - bottom), T = Math.tan(fovY * Math.PI / 360), s = Math.sin(PITCH * Math.PI / 180), c = Math.cos(PITCH * Math.PI / 180), a = { x: 0, z: 0, dist: 90 };
    for (let i = 0; i < 24; i++) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const [x, y, z] of points) { const dy = y - 1.5, dz = z - a.z, deep = a.dist - (dy * s + dz * c), px = (x - a.x) / (deep * T * aspect) * w / 2, py = (dy * c - dz * s) / (deep * T) * h / 2; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
      const k = 2 * a.dist * T / h; a.x += ((x0 + x1) / 2 - (left - right) / 2) * k; a.z -= ((y0 + y1) / 2 - (bottom - top) / 2) * k / s;
      a.dist = Math.max(least, Math.min(most, a.dist * Math.max((x1 - x0) / W, (y1 - y0) / Hh)));
    }
    return a;
  }
  // 鏡頭記成「盯著地上哪一點（x, z）、那一點在螢幕中心旁邊多遠（sx, sy）、多遠、轉幾度」，轉圈時才會繞著看的東西轉，不被面板帶偏
  frame(now) {
    if (!this.plan) return; const t = this.trees.find(t => t.id === this.at), { yaw, pitch } = this, c = Math.cos(yaw * RAD), s = Math.sin(yaw * RAD), fit = this.fit = this.aim(this.plan.points).dist;
    const g = this.free ? { ...this.goal, dist: Math.min(this.goal.dist, fit) } : t ? { x: t.x, z: t.z, near: 1, ...this.seat(this.aim([[-t.wide * 2.1, 0, 3], [t.wide * 2.1, 0, 3], [0, t.top + 4, 0]], 34)) }
      : { x: 0, z: 0, near: 0, ...this.seat(this.aim(this.plan.points.map(([x, y, z]) => [x * c - z * s, y, x * s + z * c]), 30, fit)) };
    this.goal = { ...g, yaw, pitch }; if (now || this.still.matches) this.cam = { ...this.goal }; this.wake();
  }
  seat({ x, z, dist }) { const { w, h, aspect, fovY } = this.lens(), T = Math.tan(fovY * RAD / 2), s = Math.sin(PITCH * RAD), c = Math.cos(PITCH * RAD), deep = dist + z * c; return { dist, sx: -x / (deep * T * aspect) * w / 2, sy: z * s / (deep * T) * h / 2 }; }
  // 螢幕上離中心 (sx, sy) 的那一點，落在地上離鏡頭正中央多遠（還沒轉之前的方向）
  fall2({ dist, pitch }, sx, sy) { const { w, h, aspect, fovY } = this.lens(), T = Math.tan(fovY * RAD / 2), s = Math.sin(pitch * RAD), c = Math.cos(pitch * RAD), rx = sx / (w / 2) * T * aspect, uy = sy / (h / 2) * T, t = dist * s / (s - uy * c); return [rx * t, dist * c - t * (c + uy * s)]; }
  ground2(g, sx, sy) { const a = this.fall2(g, sx, sy), b = this.fall2(g, g.sx, g.sy), x = a[0] - b[0], z = a[1] - b[1], c = Math.cos(g.yaw * RAD), s = Math.sin(g.yaw * RAD); return [g.x + x * c + z * s, g.z - x * s + z * c]; }
  touch(px, py) { const { w, h } = this.lens(); return this.ground2(this.goal, px - w / 2, h / 2 - py); }
  // 手勢：轉、拉近拉遠（手指或游標底下那一點不動）、平移
  turn(dx, dy) { this.yaw -= dx * 200 / Math.min(innerWidth, 800); this.pitch = Math.max(40, Math.min(55, this.pitch + dy * .12)); this.frame(); this.quick = this.busy; }
  zoom(f, px, py) {
    const g = this.goal, a = this.touch(px, py), dist = Math.max(22, g.dist * f); if (f > 1 && dist >= this.fit) { this.at = null; this.free = false; return this.frame(); }   // 拉到最遠就回到整座
    this.free = true; g.dist = dist; g.near = Math.max(0, Math.min(1, (this.fit * .75 - dist) / (this.fit * .75 - 36))); const b = this.touch(px, py); this.shift(a[0] - b[0], a[1] - b[1]);
  }
  pan(x0, y0, x1, y1) { const a = this.touch(x0, y0), b = this.touch(x1, y1); this.free = true; this.shift(a[0] - b[0], a[1] - b[1]); }
  shift(dx, dz) { const g = this.goal, k = Math.min(1, .4 + 2 * (1 - g.dist / this.fit)), z = this.plan.zones, X = Math.max(...z.map(q => q.x1)) * k, Z = Math.max(...z.map(q => q.z1)) * k; g.x = Math.max(-X, Math.min(X, g.x + dx)); g.z = Math.max(-Z, Math.min(Z, g.z + dz)); this.wake(); this.quick = this.busy; }
  set inset(v) { if (String(v) === String(this.pads)) return; this.pads = v; this.frame(); }
  home(now) { this.at = null; this.free = false; this.cam.yaw -= 360 * Math.round(this.yaw / 360); this.yaw = 0; this.pitch = PITCH; this.quick = 0; if (this.plan && this.layoutFor().n !== this.plan.n) return this.build(this.projects); this.frame(now); }
  resetView() { this.home(); }
  fly(id) { this.at = id; this.free = false; this.quick = 0; this.frame(); }
  // 休息：畫面開著擺在旁邊、CALM 毫秒沒人碰，葉子、鳥、鏡頭的晃動就慢慢停下來，然後完全不畫。
  // 有機器人在施工時，每 EVERY 格（10 秒）一起跳 HOPS 格（像停格動畫），其他時候站好不重畫；資料變了、有人碰到畫面，立刻恢復
  wake() { this.busy = performance.now() + 1600; this.loop?.(true); }
  stir() { this.awake = performance.now() + CALM; this.speed = 1; if (this.resting) this.loop(true); }
  get paused() { return this.hush; } set paused(v) { if (v === this.hush) return; this.hush = v; if (!v) this.stir(); }
  layoutFor() { const pads = this.pads; this.pads = [pads[0], 0, pads[2], pads[3]]; let best = null; for (let n = 2; n <= 7; n++) { const l = this.arrange(this.projects, n), d = this.aim(l.points).dist; if (!best || d < best.d - .5) best = Object.assign(l, { d }); } this.pads = pads; return best; }

  // ---- 做紙片 ----
  print(key, make) { let p = this.prints.get(key); if (!p) { const [pts, paint, cross] = make(); p = { pts, mats: this.H.printed(pts, paint, { cross }) }; this.prints.set(key, p); } return p; }
  piece(name, v = 0) { return this.print(name + v, () => { const r = P2.rng(hash(name) % 9973 + v * 31), [pts, paint] = PIECES[name](r, v); return [pts, paint, true]; }); }   // true：背面也印，繞到後面看才不是一片牛皮紙
  card(name, x, y, z, { v = 0, turn = 0, scale = 1 } = {}) { const { pts, mats } = this.piece(name, v), m = makeCard(pts, { materials: mats }); m.position.set(x, y, z); m.rotation.z = turn; m.scale.setScalar(scale); return m; }

  crown(p) {                                                                                  // 一棵樹：兩片一樣的紙十字插起來
    const great = p.kind === 'great', kind = p.species || SPECIES[p.group] || 'apple', cold = p.state === 'paused', dry = p.water === 'thirsty', lush = p.leafy ?? 1, v = hash(p.id) % 3, h = great ? 10.5 : TALL[p.stage];
    return { h, ...this.print(['tree', great, kind, p.stage, cold, dry, lush, v].join(), () => {
      const r = P2.rng(hash(kind + p.stage) % 9000 + v), k = [.84, .92, 1, 1.08][lush]; let leaf = LEAF[kind] || LEAF.apple; if (great) leaf = '#86b85e';
      leaf = shade(leaf, (v - 1) * .05); if (lush === 0) leaf = mix(leaf, '#a3a68c', .3); if (dry) leaf = mix(leaf, '#dcbf6a', .4); if (cold) leaf = mix(leaf, '#bccbd4', .6);
      const pts = kind === 'pine' ? EX.shape.pine(r, { w: h * .66 * k, h, tiers: p.stage === 'sapling' ? 3 : 4 }) : EX.shape.tree(r, { w: h * (great ? .96 : WIDTH[kind] || .82) * k, h, lobes: 7 + v, canopy: .76, trunk: great ? .2 : .24 });
      const paint = kind === 'pine' ? EX.paintPine({ leaf, trunk: C.trunk, ink: C.ink }) : EX.paintTree({ leaf, trunk: C.trunk, ink: C.ink, accents: [shade(leaf, .3), shade(leaf, -.14)] }, { trunkTop: .24, leaves: [9, 15, 21, 27][lush] + (great ? 10 : 0), berries: 0 });
      return [P2.roughen(pts, r), cold ? snowy(paint) : paint, true]; }) };
  }

  tree({ p, x, z }, index) {
    const H = this.H, node = new H.THREE.Group(), r = P2.rng(hash(p.id) % 99991); let top, wide, cross = null, crown = null, sway = .5;
    const add = (...a) => { const m = this.card(...a); node.add(m); return m; };
    if (p.state === 'stopped') { add('stump', 0, 0, 0); top = 1.5; wide = 1.1; sway = 0; }
    else if (p.stage === 'seed') { add('seed', 0, 0, 0, { scale: 1.15 }).scale.y = 1.5; top = 2.4; wide = 1.2; sway = 0; }
    else if (p.kind === 'shrub') { const n = Math.max(3, Math.min(7, p.parts.length)); for (let i = 0; i < n; i++) add('bush', ((i % 3) - 1) * 1.35 + (i > 2 ? .6 : 0), 0, i * .32 - .8, { v: i % 3, scale: .92 - i * .06 }); top = 2.2; wide = 2.6; }
    else if (p.stage === 'sprout') { add('sprout', 0, 0, 0, { scale: 1.1 }); top = 2.4; wide = 1.2; if (p.state === 'paused') add('snowbank', 0, 0, .2, { scale: .8 }); }
    else {
      const c = crown = this.crown(p); cross = crossCard(c.pts, { materials: c.mats, thickness: .08 }); node.add(cross); node.userData.follow = q => cross.userData.follow(q);
      top = c.h; wide = Math.max(...c.pts.map(q => q[0])); if (p.state === 'paused') add('snowbank', 0, 0, .9);
    }
    // 前後兩面同一個位置各貼一片，繞到背後也看得到。貼在樹冠上的東西：果實＝交付一版，黃葉＝一個還沒解決的問題，燈籠＝底下的一個服務。先放的先占位置，彼此盡量離遠
    const used = [], stick = (name, n, low, high, o) => { for (let i = 0; i < n; i++) { let best = null, far = -1;
      for (let t = 0; t < 40; t++) { const y = top * (low + r() * (high - low)), s = crown ? P2.spanAt(crown.pts, y) : [-wide, wide]; if (!s) continue; const px = (s[0] + s[1]) / 2 + (r() - .5) * (s[1] - s[0]) * .68; if (crown && Math.abs(px) < .5) continue; const d = Math.min(9, ...used.map(u => Math.hypot(u[0] - px, u[1] - y))); if (d > far) { far = d; best = [px, y]; } }
      if (best) { used.push(best); const what = typeof name === 'function' ? name(i) : name, at = o(i); for (const side of [1, -1]) add(what, best[0], best[1] - .5, side * (.13 + (i % 3) * .05), at); } } };
    if (p.kind === 'great') stick(i => p.parts[i].ok === false ? 'dark' : 'lantern', p.parts.length, .32, .84, () => ({ scale: .95, turn: (r() - .5) * .16 }));
    stick('apple', Math.min(12, p.releases.length), .32, .8, () => ({ scale: 1, turn: (r() - .5) * .4 }));
    stick('yellow', Math.min(12, p.yellow), .34, .86, () => ({ scale: 1.05, turn: (r() - .5) * 2 }));
    const body = top;
    const cam = this.front, yaw = Math.atan2(cam.x - x, cam.z + cam.dist * .68 - z) + (cross ? (hash(p.id) & 1 ? 1 : -1) * (.34 + r() * .12) : (r() - .5) * .3);   // 十字的正面偏一點，看得出兩片
    const h = H.popup(null, null, { node, height: top, x, z, yaw, sway: this.still.matches ? 0 : sway, order: this.order(z) }); if (p.kind === 'great') H.glowing(h.group);
    this.room.remove('tree/' + p.id); this.room.add('tree/' + p.id, this.room.shape(node, { x, z, yaw }));
    return { id: p.id, p, index, x, y: 0, z, top, body, wide, shrub: p.kind === 'shrub', h, sig: this.sign(p, x, z) };
  }
  // ---- 名字牌：全部重新找一次位置，只換掉有變的 ----
  clearSigns() { for (const s of this.signs || []) this.dropSign(s); this.signs = []; }
  dropSign(s) { this.room.remove('sign/' + s.id); if (!s.h) return; s.h.group.traverse(o => { for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } }); this.drop(s.h); }
  setSigns() {
    const old = new Map((this.signs || []).map(s => [s.id, s])), first = !old.size; for (const s of old.values()) this.room.remove('sign/' + s.id);
    const t0 = performance.now(), spots = placeSigns(this); this.placeMs = Math.round(performance.now() - t0); this.signs = spots.filter(s => !s.none).map(s => { const o = old.get(s.id); s.sig = JSON.stringify([s.kind, s.name, s.count, s.x, s.z, s.high, s.q.s]); if (o?.sig === s.sig) { old.delete(s.id); return Object.assign(o, { t: s.t }); }
      const node = buildSign(this, s.q, s.high); (this.later ||= []).push([s, node]); s.h = this.H.popup(null, null, { node, height: 3, x: s.x, z: s.z, yaw: s.yaw, level: true, order: this.order(s.z) + .4 }); if (!first) this.still.matches ? s.h.reset(1) : this.H.fold(s.h, true, .5); return s; }); this.signMs = Math.round(performance.now() - t0);
    for (const s of old.values()) { const h = s.h; s.h = null; this.fall(h); }
    this.plan.points = [...this.plan.points, ...this.signs.flatMap(s => [s.q.x0, s.q.x1].map(u => [s.x + u * Math.cos(s.yaw), (s.high + s.q.top) * 1.3, s.z - u * Math.sin(s.yaw)]))];      // 鏡頭也要把牌子整塊裝進來，不能只顧樹
    for (const s of this.signs) if (s.t && s.kind !== 'low') s.t.top = Math.max(s.t.body, (s.high + s.q.top) * 1.3);
    this.dress = this.dress.filter(h => { if (!h.segs || h.segs.every(g => !this.signs.some(s => this.room.all.get('sign/' + s.id)?.some(q => this.room.near(g, q))))) return true; this.room.remove(h.key); this.drop(h); return false; });
  }
  order(z) { return (Math.max(...this.plan.zones.map(q => q.z1)) + 8 - z) / 5; }               // 近的先站起來
  sign(p, x, z) { return JSON.stringify([p.kind, p.species, p.group, p.stage, p.state, p.water, p.yellow, p.leafy, p.releases.length, p.parts.map(q => q.ok), x.toFixed(1), z.toFixed(1)]); }
  drop(h) { const i = this.H.hinges.indexOf(h); if (i >= 0) this.H.hinges.splice(i, 1); h.group.removeFromParent(); h.group.traverse(o => o.geometry?.dispose()); }

  // ---- 種樹：第一次全部站起來；之後只有變了的那棵摺下去、換新的再站起來 ----
  build(projects) {
    this.projects = projects; if (!projects.length) return;
    this.room ||= new Room(); const plan = this.layoutFor(), shape = JSON.stringify([plan.n, plan.zones.map(z => [z.name, z.z0, z.z1])]), first = !this.H; let fresh = false;
    if (first) this.start(plan);
    if (shape !== this.shape) {
      this.shape = shape; this.plan = plan; this.front = this.aim(plan.points); for (const t of this.trees) this.drop(t.h); for (const h of [...this.dress, ...this.homes || []]) this.drop(h); this.clearSigns(); for (const m of this.meters?.values() || []) this.dropSign(m); this.meters = new Map(); this.room = new Room(); this.trees = []; this.dress = []; this.frame(true);
      this.ground(); this.trees = plan.spots.map((s, i) => this.tree(s, i)); this.homes = plan.homes.map(q => { const h = this.H.popup(null, null, { node: house(this, q), height: 6, x: q.x, z: q.z, yaw: 0, order: this.order(q.z) }); this.H.glowing(h.group); this.room.add('home/' + q.who, [[-3.2, 3.2, 0], [-3.2, 3.2, -2], [-3.2, 3.2, -4.3]].map(([a, b, d]) => line(q.x, q.z + d, 0, a, b, 0, 8)).concat([-3.2, 3.2].map(a => ({ ax: q.x + a, az: q.z + .4, bx: q.x + a, bz: q.z - 4.4, y0: 0, y1: 8 })))); return h; }); fresh = true; this.boards(); this.setSigns(); this.frame(true); this.fill(); this.zones = plan.zones; if (first) this.live(); this.rise();
    } else {
      this.plan = plan; const old = new Map(this.trees.map(t => [t.id, t]));
      this.trees = plan.spots.map((s, i) => { const t = old.get(s.p.id); old.delete(s.p.id); if (t && t.sig === this.sign(s.p, s.x, s.z)) return Object.assign(t, { p: s.p, index: i });
        if (t) this.fall(t.h); const n = this.tree(s, i); this.still.matches ? n.h.reset(1) : this.H.fold(n.h, true, t ? .75 : .1); return n; });
      for (const t of old.values()) this.fall(t.h);
      this.dress = this.dress.filter(h => this.trees.every(t => Math.hypot(t.x - h.x, t.z - h.z) > 1.6) || this.drop(h)); for (const id of old.keys()) this.room.remove('tree/' + id); this.setSigns(); this.frame();
    }
    this.crew?.sync(fresh); this.select(this.picked);
  }
  // 小屋旁邊的額度牌：[{ who, rows: [{ label, left, when }] }]，字都由 app.js 寫好
  quota(limits) { const grew = !!limits.length !== !!this.limits?.length; this.limits = limits; if (!this.H) return; if (grew) this.build(this.projects); this.boards(); this.wake(); }
  boards() {
    this.meters ||= new Map(); for (const q of this.homes ? this.plan.homes : []) {
      const rows = this.limits?.find(l => l.who === q.who)?.rows || [], sig = JSON.stringify(rows), old = this.meters.get(q.who); if ((old?.sig || '[]') === sig) continue; if (old) { this.dropSign(old); this.meters.delete(q.who); } if (!rows.length) continue;
      const [x, z] = meterAt(q), { w, y0, y1 } = meterSize(rows.length), id = 'home/' + q.who, segs = [line(x, z, 0, -.12, .12, 0, y0), line(x, z, 0, -w / 2, w / 2, y0, y1)];
      this.dress = this.dress.filter(h => { if (!h.segs?.some(a => segs.some(b => this.room.near(a, b)))) return true; this.room.remove(h.key); this.drop(h); return false; });
      const h = this.H.popup(null, null, { node: meter(this, rows), height: 3, x, z, yaw: 0, level: true, order: this.order(z) }); this.room.add('sign/' + id, segs); if (this.crew) h.reset(1); this.meters.set(q.who, { id, h, sig, x, z, w, y1 }); }
  }
  // 誰正在哪棵樹施工
  work(robots) { this.robots = robots; this.crew?.set(robots); }
  fall(h) { if (this.still.matches) return this.drop(h); this.H.fold(h, false); setTimeout(() => this.drop(h), 700); }
  rise() { if (this.still.matches || this.instant) for (const h of this.H.hinges) h.reset(1); else this.H.setOpen(true); this.wake(); }

  start(plan) {
    const far = Math.max(66, plan.d * 1.15), R = this.R = Math.round(Math.max(100, plan.d * .95)), H = this.H = createHarness({ ground: C.ground, stock: '#f6f1e2', view: { pitch: PITCH, dist: far, target: [0, 1.5, 0] }, bounds: { x0: -R, x1: R, z0: -R, z1: R }, autoOpen: false, roam: true, crossTurn: 40, moods: { night: NIGHT },
      light: { shadowExtent: 62, target: new Vector3(), key: '#ffe9cc', fill: '#eef0e4', fillIntensity: 1.25, skyIntensity: .62, leak: '#6f7038' }, lens: { exposure: .86, tint: [1.0, .995, 1.0], saturation: 1.02, greenDesat: .12, haze: '#d6dcb8', hazeStart: 60, hazeEnd: 150, hazeAmount: .25 } });
    const el = this.canvas = H.renderer.domElement; el.id = 'forest'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', '專案森林的紙雕畫面。同樣的內容在清單裡都有。'); this.stage.prepend(el);
    this.v3 = new Vector3(); this.ring = this.makeRing(); this.controls();
  }
  live() {                                                                                    // 開始動：會飄的葉子、鳥、蝴蝶、雲影、兩隻貓
    const H = this.H, set = H.renderer.setAnimationLoop; H.renderer.setAnimationLoop = f => { this.draw = f; this.loop(true); };
    this.loop = on => { if (this.resting === !on) return; this.resting = !on; clearInterval(this.beats); this.count = -1; set.call(H.renderer, on ? now => this.tick(now) : null); if (on) this.last = performance.now(); else if (!this.still.matches && !this.hush) this.beats = setInterval(() => this.beat(), BEAT); };
    for (const e of ['pointermove', 'pointerdown', 'wheel', 'keydown']) addEventListener(e, () => this.stir(), { passive: true, capture: true }); document.addEventListener('visibilitychange', () => document.hidden || this.stir()); this.awake = performance.now() + CALM;
    H.start(); this.post = window.__papercraft.post; this.mood();
    addEventListener('resize', () => { Object.assign(this, { slow: 0, pace: 16, paced: 0 }); if (this.plan && this.layoutFor().n !== this.plan.n) this.build(this.projects); this.frame(true); });
    H.setCameraController((t, dt, { camera, target, lights }) => {
      this.lamps = lights;
      const c = this.cam, g = this.goal, still = this.still.matches, k = still ? 1 : 1 - Math.exp(-dt * (performance.now() < this.quick ? 14 : 4.5)); for (const n in g) c[n] += (g[n] - c[n]) * k;
      const [x, z] = this.ground2(c, 0, 0), yaw = c.yaw + (still ? 0 : Math.sin(t * .21) * .5), pitch = c.pitch + (still ? 0 : Math.sin(t * .17) * .3), v = H.view, q = Math.cos(pitch * RAD) * c.dist; v.dist = c.dist; v.yaw = v.tyaw = c.yaw; v.pitch = v.tpitch = c.pitch;
      target.set(x, 1.5, z); camera.position.set(x + Math.sin(yaw * RAD) * q, 1.5 + Math.sin(pitch * RAD) * c.dist, z + Math.cos(yaw * RAD) * q); camera.lookAt(target); this.light(c.yaw); this.post.focus.copy(target);
      Object.assign(this.post.o, { focusBand: .7 - .16 * c.near, ramp: .42 - .06 * c.near, maxBlur: 9 + 4 * c.near });   // 看整座時多數清楚，看一棵時用原本的微距景深
    });
    this.crew = new Crew(this); if (this.robots) this.crew.set(this.robots);
    if (this.still.matches) return;
    const life = this.life = createLife({ scene: H.scene, camera: H.camera, heroHeight: 3.6, seed: 41, wind: [.94, .34] });
    life.fallers({ count: 30, cut: 'leaf', colors: ['#8fae5c', '#b7bb63', '#6f9a63'], size: [.16, .24], land: 9 }); life.flock({ size: 5, height: 3.6, colors: ['#f6f1e6', '#e9e2d4'] }); life.cloudShadows({ count: 3 });
    life.flyers({ count: 7, colors: ['#fff6e0', '#f3cf62', '#ea9a6a'], anchors: this.dress.filter(h => h.name === 'flowers').slice(0, 7).map(h => [h.x, h.z]), roam: 1.4 });
    for (const h of this.dress) if (h.name === 'cat') life.critter(h.group, { behaviour: 'perch' });                 // 貓坐在路邊，偶爾轉頭；不亂走，免得穿過草叢和機器人
    life.setNight(this.dark.matches ? 1 : 0); life.reset(H.target); H.onStep((t, dt) => life.update(dt, H.target));
  }
  // 燈跟著鏡頭轉：繞到哪一邊看都是同樣的受光面，不會整片背光看不出樹的狀態
  light(yaw) { const d = (yaw - (this.lit || 0)) * RAD; if (Math.abs(d) < 1e-4) return; this.lit = yaw; for (const L of [this.lamps.key, this.lamps.fill]) { const at = L.target.position; L.position.sub(at).applyAxisAngle(UP, d).add(at); } }
  mood() { if (!this.post) return; if (this.lamps) this.light(0); this.H.mixMood(this.dark.matches ? 'night' : 'day'); this.life?.setNight(this.dark.matches ? 1 : 0); this.wake(); }

  beat() { const n = this.count = ((this.count ?? -1) + 1) % EVERY; if (n >= HOPS || document.hidden || !this.crew.on.size) return; if (n === HOPS - 1) this.crew.land(); this.crew.step(BEAT / 1000); this.draw(this.clock); this.onFrame?.(this.view()); }
  tick(now) {
    if (this.hush) return this.loop(false); const rush = now < this.busy || this.H.hinges.some(h => h.pending), calm = !rush && !this.later?.length && (this.still.matches || (now > this.awake && !this.crew.moving()));
    if (calm && (this.still.matches || !this.speed) && this.drawn) return this.loop(false);
    if (!rush && (this.still.matches || now - this.last < 30)) return;                         // 沒人在動時每秒約 30 張就夠，省電
    if (!rush && this.later?.length) { const [s, node] = this.later.shift(); if (s.h) node.userData.finish(); }
    const gap = now - this.last; this.last = now; this.speed = calm ? Math.max(0, this.speed - gap / 1500) : 1; if (rush && gap > 0 && gap < 200) this.keepUp(now, gap); this.clock = (this.clock ?? now - 16) + Math.min(50, gap) * this.speed; this.draw(this.clock); if (!this.drawn) { this.drawn = true; this.canvas.classList.add('ready'); }
    this.onFrame?.(this.view());
  }

  // 跟不上就畫粗一點（最多兩級，但不低於螢幕的 1 倍，再粗字就糊了）；順了一陣子再畫細一級，每降一次就等更久才試，免得來回跳
  ratio(slow) { const full = Math.min(devicePixelRatio, 2); return Math.max(Math.min(full, 1), full / (1 + slow * .5)); }
  keepUp(now, gap) {
    this.pace = this.pace * .95 + gap * .05; this.paced++; if (now < this.eased) return;
    if (this.pace > 30 && this.slow < 2 && this.ratio(this.slow + 1) < this.ratio(this.slow)) { this.grain(this.slow + 1, now); this.retry = now + this.hold; this.hold = Math.min(this.hold * 2, 1800000); }
    else if (this.slow && this.pace < 20 && this.paced > 90 && now > this.retry) { this.grain(this.slow - 1, now); this.retry = now + this.hold; }
  }
  grain(slow, now) { const { w, h } = this.H.frame, { renderer } = this.H; Object.assign(this, { slow, pace: 16, paced: 0, eased: now + 3000 }); renderer.setPixelRatio(this.ratio(slow)); renderer.setSize(w, h, false); this.post.setSize(w, h); }

  // ---- 印地面：每一區一張撕下來的色紙，中間一條小路 ----
  ground() {
    const H = this.H, before = new Set(H.scene.children); for (const m of this.sheets || []) { m.removeFromParent(); m.material.map?.dispose(); m.geometry.dispose(); }
    const zs = this.plan.zones, z0 = Math.min(...zs.map(z => z.z0)), z1 = Math.max(...zs.map(z => z.z1)), area = (H.bounds.x1 - H.bounds.x0) * (H.bounds.z1 - H.bounds.z0), phone = matchMedia('(pointer:coarse)').matches;
    const road = P2.pathLine([[7, H.bounds.z1], [1.5, z1 + 5], ...Array.from({ length: 6 }, (_, i) => [i % 2 ? .45 : -.45, z1 + (z0 - z1) * i / 5]), [0, z0 - 2.6]]).pts, yard = this.plan.homes.map(({ door: [x, z] }) => P2.pathLine([[0, z0 - 1.2], [x * .55, z0 - 2.9], [x, z + 1.6], [x, z + .1]]).pts);
    H.printGround(({ g, X, Z, rnd, ppu, washes, torn, bandOf, line, drifts }) => {
      washes(['#bfcda0', '#c6d3aa', '#d6dcb8', '#d3d3a8']);
      for (const z of zs) { const w = (z.x1 - z.x0) / 2 + .4, d = (z.z1 - z.z0) / 2 + 1, cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2, q = hash(z.name) % 7, edge = k => Array.from({ length: 72 }, (_, i) => { const a = i / 72 * 6.2832, c = Math.cos(a), s = Math.sin(a), e = .36, u = 1 + .018 * Math.sin(a * 5 + q) + .012 * Math.sin(a * 11 + q * 2); return [cx + Math.sign(c) * Math.abs(c) ** e * w * k * u, cz + Math.sign(s) * Math.abs(s) ** e * d * k * u]; });
        torn(edge(1.03), '#efe6cb'); torn(edge(1), ZONE[z.name] || '#cfcaa6'); torn(edge(.9), P2.rgba(shade(ZONE[z.name] || '#cfcaa6', .1), .45), 'rgba(0,0,0,0)'); }
      for (const q of yard) torn(bandOf(q, 1.15), C.path); torn(bandOf(road, 1.35), C.path); for (const q of [road, ...yard]) line(q, 1.1, P2.rgba('#fbf3dc', .5));
      for (let k = 0; k < 900; k++) { const q = k % 5 ? road : yard[k % 2], [x, z] = q[Math.floor(rnd() * q.length)]; g.fillStyle = P2.rgba(shade(C.path, -.3), .5); g.beginPath(); g.ellipse(X(x + (rnd() - .5) * 2.1), Z(z + (rnd() - .5)), .09 * ppu, .06 * ppu, rnd() * 3, 0, 7); g.fill(); }
      for (const { p, x, z } of this.plan.spots) if (p.stage !== 'seed') { g.fillStyle = P2.rgba(p.state === 'paused' ? '#f5f5ee' : p.water === 'watered' ? '#6f7f4e' : '#8f7a4c', p.state === 'paused' ? .85 : .28); g.beginPath(); g.ellipse(X(x), Z(z), 1.9 * ppu, 1.15 * ppu, 0, 0, 7); g.fill(); }
      drifts((x, y) => { g.strokeStyle = P2.rgba(rnd() < .5 ? '#7b8a52' : '#97a263', .7); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 3, y - 5 - rnd() * 5); g.stroke(); });
    }, { ppu: Math.min(22, Math.sqrt((phone ? 1.2e7 : 5e7) / area)) });
    this.road = road; this.gate = z0 - 2.4; this.sheets = H.scene.children.filter(o => !before.has(o));
  }

  // ---- 點綴：只放草、花、石頭、小丘，不放樹，免得跟專案搞混 ----
  fill() {
    const H = this.H, r = P2.rng(77), zs = this.plan.zones, z0 = Math.min(...zs.map(z => z.z0)), inside = (x, z, m) => zs.some(q => x > q.x0 - m && x < q.x1 + m && z > q.z0 - m && z < q.z1 + m), clear = (x, z, m) => this.trees.every(t => Math.hypot(t.x - x, (t.z - z) * 1.1) > m) && this.road.every(q => Math.hypot(q[0] - x, q[1] - z) > 1.9) && (Math.abs(x) > 9 || z > z0 + .8 || z < z0 - ROOM - 5), placed = [];
    const put = (name, x, z, scale, v = Math.floor(r() * 3), yaw = null) => { const { pts, mats } = this.piece(name, v), key = `dress/${this.dress.length}/${x.toFixed(1)}`, turn = yaw ?? (r() - .5) * .5, segs = this.room.shape({ traverse: f => f({ userData: { card: { outline: pts } }, updateMatrix() {}, parent: null }) }, { x, z, yaw: turn, scale }); if (name !== 'hill' && !this.room.free(segs, .45)) return null; this.room.add(key, segs); const h = H.popup(pts, null, { materials: mats, x, z, scale, yaw: turn, order: this.order(z), sway: this.still.matches || name === 'rock' || name === 'hill' ? 0 : .5 }); h.name = name; h.key = key; h.segs = segs; this.dress.push(h); placed.push([x, z]); return h; };
    const z1 = Math.max(...zs.map(z => z.z1)), X = Math.max(...zs.map(z => z.x1)), side = (x, z) => { const a = Math.atan2(-x, -z); return (Math.abs(a) > Math.PI / 2 ? a - Math.sign(a) * Math.PI : a) * .5; };   // 兩側的斜斜朝裡，從哪邊看都還有一點面
    for (const [x, z] of [[-Math.max(X * .62, 13), z0 - 9], [Math.max(X * .5, 13), z0 - 11], [-X - 13, z0 + 6], [X + 12, z0 + 10], [X + 13, z1 - 12], [-X - 14, z1 - 8], [-X * .5, z1 + 13], [X * .7, z1 + 12]]) { const a = side(x, z); for (let k = 0; k < 3; k++) { const d = (k - 1) * 1.25, w = (k - 1) * .9; put('hill', x + w * Math.cos(a) + d * Math.sin(a), z + d * Math.cos(a) - w * Math.sin(a), 1, k, a); } }
    const M = this.R * .42; for (let gz = z0 - M; gz < z1 + M; gz += 3.4) for (let gx = -X - M; gx < X + M; gx += 3.9) {
      const x = gx + (r() - .5) * 2.4, z = gz + (r() - .5) * 2.2, a = r(), size = .8 + r() * .45, lush = .5 + .5 * Math.sin(x * .17 + 1) * Math.sin(z * .15 + 2), out = Math.hypot(Math.max(0, Math.abs(x) - X), Math.max(0, z0 - z, z - z1)) / M; if (this.dress.length > 420 || out > 1) continue;
      if (inside(x, z, .6)) { if (clear(x, z, 2.5) && a < .8) put(a < .45 ? 'tuft' : a < .6 ? 'flowers' : a < .7 ? 'mushroom' : 'rock', x, z, size * (a < .45 || a >= .6 ? .72 : .5)); }
      else if (clear(x, z, 3) && a < (.35 + lush * .6) * (1 - out * .75) && placed.every(q => Math.hypot(q[0] - x, q[1] - z) > 1.7)) put(a < .3 ? 'bush' : a < .45 ? 'tuft' : a < .62 ? 'flowers' : 'rock', x, z, size * 1.15, undefined, side(x, z) + (r() - .5) * .4);
    }
    this.cats ||= ['#d98a3e', '#8f8172'].map(coat => EX.critter.cat(1.9, { coat })).map(([pts, paint]) => [pts, H.printed(pts, paint, { cross: true })]); [[1.2, .3], [-1, .72]].forEach(([dx, k], i) => { const at = z => { const q = this.road.reduce((a, b) => Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a); return [q[0] + dx * .9, z]; }, clear = ([x, z]) => !this.signs.some(s => Math.abs(s.x - x) < s.q.w / 2 + 1.6 && z - s.z > -.6 && z - s.z < 2.6) && !this.trees.some(t => Math.abs(t.x - x) < t.wide / 2 + 1 && Math.abs(t.z - z) < 1);
      const spots = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map(d => at(z0 + (z1 - z0) * k + d)), [x, z] = spots.find(clear) || spots[0], h = H.popup(this.cats[i][0], null, { materials: this.cats[i][1], x, z, yaw: 0, order: this.order(z) }), segs = [line(x, z, 0, -1, 1, 0, 2.1)]; for (const o of this.dress.filter(o => o.segs?.some(g => this.room.near(g, segs[0])))) { this.room.remove(o.key); this.drop(o); o.gone = true; } this.dress = this.dress.filter(o => !o.gone); h.name = 'cat'; h.key = 'cat/' + i; h.segs = segs; this.room.add(h.key, segs); this.dress.push(h); });
  }

  // 選到的樹腳下：手畫的墨水圈
  makeRing() {
    const T = this.H.THREE, c = document.createElement('canvas'), g = c.getContext('2d'), r = P2.rng(5); c.width = c.height = 256; g.lineCap = 'round'; g.strokeStyle = '#4a3524';
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + (r() - .5) * .12; g.lineWidth = 9 + r() * 5; g.beginPath(); for (let k = 0; k <= 3; k++) { const b = a + k / 3 * .42, q = 108 * (.98 + r() * .03); g.lineTo(128 + Math.cos(b) * q, 128 + Math.sin(b) * q); } g.stroke(); }
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: .8, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .07; m.visible = false; this.H.scene.add(m); return m;
  }
  select(id) { this.picked = id; const t = this.trees.find(t => t.id === id); if (!this.ring) return; this.ring.visible = !!t; if (t) { this.ring.position.set(t.x, .07, t.z); this.ring.scale.setScalar(t.wide * 2 + 1.2); } this.wake(); }
  setSound(on) { soundOn = on; if (!sound) return; if (on) unlock.call(sound); sound.setMuted(!on); }

  controls() {                                                                                // 一指或左鍵拖曳轉圈；滾輪、兩指縮放；兩指、右鍵或 Shift 拖曳平移；點一下選樹
    const el = this.canvas, on = new Map(); let moved = 0, many = false, slide = false; el.style.touchAction = 'none';
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaY * [1, 16, 400][e.deltaMode]; if (d) this.zoom(Math.exp(Math.max(-240, Math.min(240, d)) * (e.ctrlKey ? .01 : .002)), e.clientX, e.clientY); }, { passive: false });
    el.addEventListener('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch {} if (!on.size) { moved = 0; many = false; slide = e.button > 0 || e.shiftKey || e.ctrlKey; } on.set(e.pointerId, [e.clientX, e.clientY]); if (on.size > 1) many = true; });
    el.addEventListener('pointermove', e => { const a = on.get(e.pointerId), x = e.clientX, y = e.clientY; if (!a) { if (!on.size && e.pointerType === 'mouse') el.style.cursor = this.hit(e) ? 'pointer' : 'grab'; return; }
      const other = [...on].find(([id]) => id !== e.pointerId)?.[1]; on.set(e.pointerId, [x, y]); moved += Math.hypot(x - a[0], y - a[1]); if (!this.goal || (moved < 6 && !many)) return;
      if (other) { const m = [(x + other[0]) / 2, (y + other[1]) / 2]; this.pan((a[0] + other[0]) / 2, (a[1] + other[1]) / 2, ...m); this.zoom(Math.max(20, Math.hypot(a[0] - other[0], a[1] - other[1])) / Math.max(20, Math.hypot(x - other[0], y - other[1])), ...m); }
      else if (slide) this.pan(...a, x, y); else if (!many) this.turn(x - a[0], y - a[1]); });
    const up = e => { const tap = on.delete(e.pointerId) && e.type === 'pointerup' && moved < 6 && !many && !slide; if (tap) this.onPick(this.hit(e)?.id || null); this.wake(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  hit(e) {                                                                                    // 看螢幕上離樹幹線段多近
    const x = e.clientX, y = e.clientY, v = this.view(), named = this.nameAt?.(x, y); let best = null, near = 1e9; if (named && !(named[6] && this.behind(named[6]))) return named[4]?.startsWith('home/') ? { id: named[4] } : this.trees.find(t => t.id === named[4]);
    for (const t of this.trees) { const a = this.project([t.x, 0, t.z], v), c = this.project([t.x, t.top, t.z], v); if (!a || !c) continue;
      const px = v.k / a[2], k = Math.max(0, Math.min(1, ((x - a[0]) * (c[0] - a[0]) + (y - a[1]) * (c[1] - a[1])) / ((c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2 || 1))), d = Math.hypot(x - a[0] - (c[0] - a[0]) * k, y - a[1] - (c[1] - a[1]) * k), reach = Math.max(14, t.wide * px * .95), score = d / reach + a[2] * .02;
      if (d < reach && score < near) { near = score; best = t; } }                            // 先看點得多準，差不多準才挑比較近的
    return best;
  }

  plates(v) {
    const out = []; for (const s of this.signs) { if (!s.t) continue; const c = Math.cos(s.yaw), n = Math.sin(s.yaw), b = [s.high + s.q.low, s.high + s.q.top].flatMap(y => [s.q.x0, s.q.x1].map(u => this.project([s.x + u * c, y * 1.3, s.z - u * n], v))); if (b.some(p => !p)) continue; const x = b.map(p => p[0]), y = b.map(p => p[1]); out.push([Math.min(...x), Math.min(...y), Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y), s.t.id, b[0][2], s]); }
    for (const m of this.crew?.on.values() || []) { if (!m.at || m.kid) continue; const a = this.project([m.at[0], 0, m.at[1]], v), b = this.project([m.at[0], 2.3, m.at[1]], v); if (a && b) { const w = v.k / a[2] * 1.5; out.push([a[0] - w / 2, b[1], w, a[1] - b[1], m.r.project, a[2]]); } }
    for (const [id, x, z, n, y] of [...this.plan.homes.map(h => ['home/' + h.who, h.x, h.z - 1, 2.8, 7]), ...[...this.meters?.values() || []].map(m => [m.id, m.x, m.z, m.w / 2, m.y1])]) { const b = [[-n, 0], [n, 0], [-n, y], [n, y]].map(([u, y]) => this.project([x + u, y, z], v)); if (b.some(p => !p)) continue; const X = b.map(p => p[0]), Y = b.map(p => p[1]); out.push([Math.min(...X), Math.min(...Y), Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y), id, b[0][2] + 50]); }     // 點小屋或額度牌看額度；排最後，樹和牌子先
    return out.sort((a, b) => a[5] - b[5]);
  }

  view() { const { w, h, fovY } = this.H.frame; return { w, h, k: h / 2 / Math.tan(fovY * Math.PI / 360) }; }
  project(p, v) { const c = this.H.camera, q = this.v3.set(...p).applyMatrix4(c.matrixWorldInverse), z = -q.z; if (z < 1) return null; q.applyMatrix4(c.projectionMatrix); return [(q.x * .5 + .5) * v.w, (.5 - q.y * .5) * v.h, z]; }
  // 螢幕上這一點是不是被比較近的樹擋住（名字用，免得後面的名字浮在前面的樹上）
  // 牌子從現在的鏡頭看，是不是被別的紙擋住了（轉到後面看時會有）
  behind(s) { const e = this.H.camera.position, y = (s.high + s.q.h / 2) * 1.3, dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz); return !!this.room.ray(s.x, y, s.z, dx / d, dz / d, (e.y - y) / d, Math.min(d, 14), o => o !== 'sign/' + s.id); }
}

/** 面板用的紙纖維紋：同一張紙，只留很淡的深淺，不影響讀字 */
export const fibre = () => P2.paperSheet({ size: 384, color: '#fffdf8', seed: 4, fibres: .7, mottle: .012, grain: .012, tooth: .02, inclusions: .3 }).toDataURL();
