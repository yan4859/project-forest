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
export const corners = z0 => homes(z0).flatMap(h => [[h.x - W / 2, 0, h.z], [h.x + W / 2, 0, h.z], [h.x, WALL + ROOF + .8, h.z - DEEP / 2]]);

const arch = (k = 0) => { const r = DOOR.w / 2 + k, top = DOOR.h - DOOR.w / 2; return [[DOOR.x - r, .1], [DOOR.x + r, .1], ...Array.from({ length: 13 }, (_, i) => [DOOR.x + Math.cos(i / 12 * Math.PI) * r, top + Math.sin(i / 12 * Math.PI) * r])]; };
const fill = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
export function house(forest, { who }) {
  const { H } = forest, { name, roof, door } = LOOK[who], paint = { wall: '#f0e2c4', roof, window: '#ffd98a', ink: INK, door, trim: roof, frame: '#6a4326' }, paper = H.paper, print = { pxPerUnit: 44, effects: 1 };
  const face = EX.paintHouse(paint, { wallH: WALL, windows: 1 }), front = P => { face(P); P.layer(g => fill(g, arch(.24)), '#7b5130', { lip: .8, depth: .8 }); };
  const node = boxFold({ w: W, d: DEEP, wallH: WALL, roofH: ROOF, overhang: .35, paper, seed: who === 'claude' ? 31 : 57, paints: { front, gable: EX.paintWall(paint, { windows: 1, wallH: WALL }), roof: EX.paintRoof(paint, { rows: 6 }) }, holes: { front: [arch()] }, print });
  const back = makeCard(P2.shape.rect(W, WALL), { paper, paint: EX.paintWall(paint, { windows: 2, wallH: WALL }), pxPerUnit: 32, seed: 9 }); back.rotation.y = Math.PI; back.position.z = -DEEP - .05; node.add(back);                             // 後牆：繞到後面看也是一間房子
  const inside = new H.THREE.Mesh(new H.THREE.PlaneGeometry(W - .2, WALL - .1), new H.THREE.MeshBasicMaterial({ color: '#3a2a1c' })); inside.position.set(0, WALL / 2, -DEEP + .1); const floor = new H.THREE.Mesh(new H.THREE.PlaneGeometry(W - .1, DEEP - .1).rotateX(-Math.PI / 2), new H.THREE.MeshBasicMaterial({ color: '#6b4f36' })); floor.position.set(0, .05, -DEEP / 2 - .05); node.add(inside, floor);   // 屋裡暗暗的，看不到外面的草地
  for (const s of [1, -1]) {                                                                    // 屋脊上的木招牌，前後各一片
    const w = name.length * .56 + .9, m = makeCard(P2.shape.rect(w, 1.25), { paper, pxPerUnit: 60, seed: 3 + s, edgeWidth: .04, paint: P => { EX.paintWood({ wood: WOOD, ink: INK }, { planks: 2 })(P); P.text(name, 0, .62, { size: .82, color: INK, weight: 700, align: 'center', baseline: 'middle' }); } });
    m.position.set(0, .1, s * .06); m.rotation.y = s > 0 ? 0 : Math.PI; node.userData.ridge.add(m);
  }
  const fold = node.userData.follow; node.userData.follow = p => { fold(p); back.scale.y = inside.scale.y = floor.scale.z = Math.max(.01, Math.min(1, (p - .1) * 2)); }; node.userData.follow(1);
  return node;
}
