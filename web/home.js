// 路盡頭的兩間小屋：Claude 橘屋頂、Codex 藍屋頂。用 papercraft 的立體小屋（boxFold：牆和屋頂從書頁上折起來）和鄉村小屋的印法。
// 門是真的挖空的：機器人從這裡走出來，收工再走回去。
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, boxFold } from 'papercraft/lib/paperkit-3d.js';
import * as EX from 'papercraft/examples/countryside.js';

const W = 5.6, DEEP = 4, WALL = 3.7, ROOF = 2.3, DOOR = { x: 1.4, w: 1.9, h: 3 };
const LOOK = { claude: { name: 'Claude', roof: '#dd7a3b', door: '#a9572a' }, codex: { name: 'Codex', roof: '#4a86c5', door: '#2f5f95' } };
const INK = '#4a3524', WOOD = '#d9b27c';
export const ROOM = 7;                                                                          // 小屋和前院從森林最後面往後占多深
// 兩間小屋的位置：路的兩邊，正面朝著森林。door 是門口（世界座標）
export const homes = z0 => ['claude', 'codex'].map((who, i) => { const x = i ? 4.5 : -4.5, z = z0 - ROOM + 1; return { who, x, z, door: [x + DOOR.x, z] }; });
// 額度牌：立在小屋外側的一塊小木牌，一段額度一列。遠遠看只要看得出顏色：綠＝還很多，黃＝剩一半以下，紅＝剩兩成以下；完整的字點小屋看
const METER = { w: 3.7, row: 1, up: 1.1, tall: 1.3 }, top = n => METER.up + n * METER.row + .2;
export const meterAt = h => [h.x + Math.sign(h.x) * 5.6, h.z + .3];
export const meterSize = n => ({ w: METER.w, y0: METER.up * METER.tall, y1: top(n) * METER.tall });
export const corners = (z0, meter) => homes(z0).flatMap(h => { const [x, z] = meterAt(h); return [[h.x - W / 2, 0, h.z], [h.x + W / 2, 0, h.z], [h.x, WALL + ROOF + .8, h.z - DEEP / 2], ...(meter ? [[x - METER.w / 2, 0, z], [x + METER.w / 2, 0, z]] : [])]; });
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif', tone = left => left > 50 ? '#8cc265' : left > 20 ? '#f3c13a' : '#e5614c';
export function meter(forest, rows) {
  const { w, row, up, tall } = METER, h = top(rows.length), x = w / 2, c = .14, node = new forest.H.THREE.Group();
  const pts = [[-.12, 0], [.12, 0], [.12, up], [x - c, up], [x, up + c], [x, h - c], [x - c, h], [-x + c, h], [-x, h - c], [-x, up + c], [-x + c, up], [-.12, up]];
  for (const s of [1, -1]) {                                                                    // 前後各印一片，繞到後面字也不會反
    const m = makeCard(pts, { paper: forest.H.paper, pxPerUnit: 84, seed: 5 + s, effects: 1, edgeWidth: .03, thickness: s > 0 ? .06 : .02, back: false, paint: P => {
      P.fill('#9a7046'); P.felt(.6); P.layer(g => g.fillRect(-x, up - .01, w, h - up + .02), WOOD, { lip: .6, depth: .5, shadow: 0 });
      rows.forEach((r, i) => { const y = h - .16 - row * (i + 1) + .06, H = row - .12, L = -x + .18, full = w - .36, k = r.left == null ? 0 : Math.max(.04, Math.min(1, r.left / 100));
        P.layer(g => g.fillRect(L, y, full, H), r.left == null ? '#d8cdb8' : P2.mix(tone(r.left), '#fffaf0', r.left > 20 ? .72 : .5), { lip: .3, depth: .4 }); if (k) P.layer(g => g.fillRect(L, y, full * k, H), tone(r.left), { lip: .2, depth: .3, shadow: 0 });
        P.text(r.label, 0, y + H / 2, { size: .54, color: INK, weight: 700, align: 'center', baseline: 'middle', font: FONT, maxWidth: full - .1 }); }); } });
    m.scale.y = tall; if (s < 0) { m.rotation.y = Math.PI; m.position.z = -.045; } node.add(m);
  }
  return node;
}

const arch = (k = 0) => { const r = DOOR.w / 2 + k, top = DOOR.h - DOOR.w / 2; return [[DOOR.x - r, .1], [DOOR.x + r, .1], ...Array.from({ length: 13 }, (_, i) => [DOOR.x + Math.cos(i / 12 * Math.PI) * r, top + Math.sin(i / 12 * Math.PI) * r])]; };
const fill = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
export function house(forest, { who }) {
  const { H } = forest, { name, roof, door } = LOOK[who], paint = { wall: '#f0e2c4', roof, window: '#ffd98a', ink: INK, door, trim: roof, frame: '#6a4326' }, paper = H.paper, print = { pxPerUnit: 44, effects: 1 };
  const face = EX.paintHouse(paint, { wallH: WALL, windows: 1 }), front = P => { face(P); P.layer(g => fill(g, arch(.24)), '#7b5130', { lip: .8, depth: .8 }); };
  const node = boxFold({ w: W, d: DEEP, wallH: WALL, roofH: ROOF, overhang: .35, paper, seed: who === 'claude' ? 31 : 57, paints: { front, gable: EX.paintWall(paint, { windows: 1, wallH: WALL }), roof: EX.paintRoof(paint, { rows: 6 }) }, holes: { front: [arch()] }, print });
  const back = makeCard(P2.shape.rect(W, WALL), { paper, paint: EX.paintWall(paint, { windows: 2, wallH: WALL }), pxPerUnit: 32, seed: 9 }); back.rotation.y = Math.PI; back.position.z = -DEEP - .05; node.add(back);                             // 後牆：繞到後面看也是一間房子
  const inside = new H.THREE.Mesh(new H.THREE.PlaneGeometry(W - .2, WALL - .1), new H.THREE.MeshBasicMaterial({ color: '#3a2a1c' })); inside.position.set(0, WALL / 2, -DEEP + .1); const floor = new H.THREE.Mesh(new H.THREE.PlaneGeometry(W - .1, DEEP - .1).rotateX(-Math.PI / 2), new H.THREE.MeshBasicMaterial({ color: '#6b4f36' })); floor.position.set(0, .05, -DEEP / 2 - .05); node.add(inside, floor);   // 屋裡暗暗的，看不到外面的草地
  for (const s of [1, -1]) {                                                                    // 屋脊上的木招牌，前後各一片，只寫名字，比房子窄
    const w = name.length * .56 + .9, m = makeCard(P2.shape.rect(w, 1.25), { paper, pxPerUnit: 60, seed: 3 + s, edgeWidth: .04, paint: P => { EX.paintWood({ wood: WOOD, ink: INK }, { planks: 2 })(P); P.text(name, 0, .62, { size: .82, color: INK, weight: 700, align: 'center', baseline: 'middle' }); } });
    m.position.set(0, .1, s * .06); m.rotation.y = s > 0 ? 0 : Math.PI; node.userData.ridge.add(m);
  }
  const fold = node.userData.follow; node.userData.follow = p => { fold(p); back.scale.y = inside.scale.y = floor.scale.z = Math.max(.01, Math.min(1, (p - .1) * 2)); }; node.userData.follow(1);
  return node;
}
