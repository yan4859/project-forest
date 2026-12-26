// 路盡頭的兩間小屋：Claude 橘屋頂、Codex 藍屋頂。用 papercraft 的立體小屋（boxFold：牆和屋頂從書頁上折起來）和鄉村小屋的印法。
// 門是真的挖空的：機器人從這裡走出來，收工再走回去。
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, boxFold } from 'papercraft/lib/paperkit-3d.js';
import * as EX from 'papercraft/examples/countryside.js';

const W = 5.6, DEEP = 4, WALL = 3.7, ROOF = 2.3, DOOR = { x: 1.4, w: 1.9, h: 3 };
const LOOK = { claude: { name: 'Claude', roof: '#dd7a3b', door: '#a9572a', full: '#f39a55' }, codex: { name: 'Codex', roof: '#4a86c5', door: '#2f5f95', full: '#7fb4e4' } };
const INK = '#4a3524', WOOD = '#d9b27c';
export const ROOM = 7;                                                                          // 小屋和前院從森林最後面往後占多深
// 兩間小屋的位置：路的兩邊，正面朝著森林。door 是門口（世界座標）
export const homes = z0 => ['claude', 'codex'].map((who, i) => { const x = i ? 5.8 : -5.8, z = z0 - ROOM + 1; return { who, x, z, door: [x + DOOR.x, z] }; });
const BOARD = 11, ROW = 1.4, HEAD = 1.5, TALL = 1.3, high = n => HEAD + n * ROW + .16;             // 額度牌：多寬、一列多高、名字那一列多高；TALL 跟名字牌一樣先拉高，從上往下看字才不扁
// board：有額度牌的話，鏡頭要把它也裝進來
export const corners = (z0, board) => homes(z0).flatMap(h => [[h.x - W / 2, 0, h.z], [h.x + W / 2, 0, h.z], ...(board ? [-1, 1] : [0]).map(s => [h.x + s * BOARD / 2, WALL + ROOF + (board ? .1 + high(2) * TALL : .8), h.z - DEEP / 2])]);

const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
// 屋脊上的木招牌，前後各一片。有額度時加高，一段額度一列：色條是還剩多少，剩兩成以下變紅；右邊是幾點重置
export function sign(forest, node, who, rows = []) {
  const { name, full } = LOOK[who], n = rows.length, w = n ? BOARD : name.length * .56 + .9, h = n ? high(n) : 1.25, L = -w / 2 + .3, R = w / 2 - .3;
  for (const m of node.userData.boards || []) { m.removeFromParent(); m.geometry.dispose(); for (const x of [].concat(m.material)) { x.map?.dispose(); x.dispose(); } }
  node.userData.boards = [1, -1].map(s => {
    const text = (P, t, x, y, size, align, weight = 700, color = INK) => P.text(t, x, y, { size, color, weight, align, baseline: 'middle', font: FONT });
    const m = makeCard(P2.shape.rect(w, h), { paper: forest.H.paper, pxPerUnit: n ? 72 : 60, seed: 3 + s, edgeWidth: .04, paint: P => {
      EX.paintWood({ wood: n ? '#e6cfa0' : WOOD, ink: INK }, { planks: n ? 1 : 2 })(P); if (!n) return text(P, name, 0, .62, .82, 'center');
      text(P, name, L + .1, h - .8, 1.1, 'left'); if (rows.some(r => r.when)) text(P, '重置', R - .1, h - .84, .8, 'right', 600);
      rows.forEach((r, i) => { const y = h - HEAD - ROW * (i + 1) + .1, H = ROW - .14, k = r.left == null ? 0 : Math.max(0, Math.min(1, r.left / 100));
        P.layer(g => g.fillRect(L, y, R - L, H), '#fffaf0', { lip: .4, depth: .5 }); if (k) P.layer(g => g.fillRect(L, y, (R - L) * k, H), r.left <= 20 ? '#e8705c' : full, { lip: .2, depth: .3 });
        text(P, r.label, L + .14, y + H / 2, .9, 'left'); text(P, r.when, R - .12, y + H / 2, .82, 'right', 600); }); } });
    m.scale.y = n ? TALL : 1; m.position.set(0, .1, s * .06); m.rotation.y = s > 0 ? 0 : Math.PI; node.userData.ridge.add(m); return m;
  });
}

const arch = (k = 0) => { const r = DOOR.w / 2 + k, top = DOOR.h - DOOR.w / 2; return [[DOOR.x - r, .1], [DOOR.x + r, .1], ...Array.from({ length: 13 }, (_, i) => [DOOR.x + Math.cos(i / 12 * Math.PI) * r, top + Math.sin(i / 12 * Math.PI) * r])]; };
const fill = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
export function house(forest, { who }) {
  const { H } = forest, { roof, door } = LOOK[who], paint = { wall: '#f0e2c4', roof, window: '#ffd98a', ink: INK, door, trim: roof, frame: '#6a4326' }, paper = H.paper, print = { pxPerUnit: 44, effects: 1 };
  const face = EX.paintHouse(paint, { wallH: WALL, windows: 1 }), front = P => { face(P); P.layer(g => fill(g, arch(.24)), '#7b5130', { lip: .8, depth: .8 }); };
  const node = boxFold({ w: W, d: DEEP, wallH: WALL, roofH: ROOF, overhang: .35, paper, seed: who === 'claude' ? 31 : 57, paints: { front, gable: EX.paintWall(paint, { windows: 1, wallH: WALL }), roof: EX.paintRoof(paint, { rows: 6 }) }, holes: { front: [arch()] }, print });
  const back = makeCard(P2.shape.rect(W, WALL), { paper, paint: EX.paintWall(paint, { windows: 2, wallH: WALL }), pxPerUnit: 32, seed: 9 }); back.rotation.y = Math.PI; back.position.z = -DEEP - .05; node.add(back);                             // 後牆：繞到後面看也是一間房子
  const inside = new H.THREE.Mesh(new H.THREE.PlaneGeometry(W - .2, WALL - .1), new H.THREE.MeshBasicMaterial({ color: '#3a2a1c' })); inside.position.set(0, WALL / 2, -DEEP + .1); const floor = new H.THREE.Mesh(new H.THREE.PlaneGeometry(W - .1, DEEP - .1).rotateX(-Math.PI / 2), new H.THREE.MeshBasicMaterial({ color: '#6b4f36' })); floor.position.set(0, .05, -DEEP / 2 - .05); node.add(inside, floor);   // 屋裡暗暗的，看不到外面的草地
  sign(forest, node, who);
  const fold = node.userData.follow; node.userData.follow = p => { fold(p); back.scale.y = inside.scale.y = floor.scale.z = Math.max(.01, Math.min(1, (p - .1) * 2)); }; node.userData.follow(1);
  return node;
}
