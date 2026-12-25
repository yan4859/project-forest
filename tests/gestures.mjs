// 手勢測試：ACT=$PWD/tests/gestures.mjs node tools/chrome.mjs shot build/g.png 1440 900（手機尺寸 375 812 會改測觸控）
// 注意：這樣模擬的滾輪，頁面只收到一半的量（螢幕倍率 2）
export default async ({ send, run, wait, size }) => {
  const ok = (name, good, more = '') => console.log(good ? '✓' : '✗', name, more), near = (a, b, t) => Math.hypot(a[0] - b[0], a[1] - b[1]) < t;
  const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
  const drag = async (x0, y0, x1, y1, o = {}) => { await mouse('mousePressed', x0, y0, o); for (let i = 1; i <= 12; i++) await mouse('mouseMoved', x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12, o); await mouse('mouseReleased', x1, y1, { ...o, buttons: 0 }); await wait(700); };
  const state = () => run(`const f=forest,c=f.cam; return {yaw:c.yaw,pitch:c.pitch,dist:c.dist,x:c.x,z:c.z,free:f.free,fit:f.fit,hash:location.hash,peek:!document.querySelector('#peek').hidden}`);
  const spot = id => run(`const f=forest,t=f.trees.find(t=>t.id==='${id}'),p=f.project([t.x,1.5,t.z],f.view()); return [p[0],p[1]]`);
  const all = () => run(`const f=forest,v=f.view(),keep=f.nameAt; f.nameAt=null; let n=0,k=0; for(const t of f.trees){const q=f.project([t.x,t.body*.55,t.z],v); n++; if(f.hit({clientX:q[0],clientY:q[1]})?.id===t.id)k++} f.nameAt=keep; return k+'/'+n`);
  if (size[0] > 768) {
    await drag(700, 700, 1100, 700); let s = await state(); ok('左鍵拖曳轉圈，不會誤點', Math.abs(s.yaw + 100) < 3 && s.hash.length < 4, `轉了 ${s.yaw.toFixed(0)} 度`);
    for (let i = 0; i < 3; i++) await drag(1100, 600, 500, 600); s = await state(); ok('可以一直轉超過一圈', s.yaw > 340, `${s.yaw.toFixed(0)} 度`);
    await run(`document.querySelector('#whole').click()`); await wait(1800); s = await state(); ok('「看整座森林」回正', Math.abs(s.yaw) < 1, `${s.yaw.toFixed(1)} 度`);
    const plates = await run(`const f=forest,v=f.view(); let k=0; const miss=[]; const all=f.signs.filter(s=>s.t); for(const s of all){ const q=f.project([s.x,(s.high+s.q.h/2)*1.3,s.z],v); f.hit({clientX:q[0],clientY:q[1]})?.id===s.id?k++:miss.push(s.name); } return [k,all.length,miss.join('、')]`); ok('點名字牌等於點那棵樹', plates[0] === plates[1], `${plates[0]}/${plates[1]} ${plates[2]}`);
    const out = []; for (const y of [0, 45, 135, 180, 225, 315]) { await run(`forest.yaw=${y}; forest.frame()`); await wait(1500); out.push(`${y}度 ${await all()}`); } ok('各角度點得到的樹', true, out.join('、'));
    await run(`forest.home(true)`); await wait(300); let a = await spot('recipe-box'); for (let i = 0; i < 6; i++) await mouse('mouseWheel', a[0], a[1], { button: 'none', buttons: 0, deltaX: 0, deltaY: -200 }); await wait(1000); let b = await spot('recipe-box'); s = await state();
    ok('滾輪拉近，游標下的樹不動', s.free && s.dist < s.fit * .4 && near(a, b, 12), `距離 ${s.fit.toFixed(0)}→${s.dist.toFixed(0)}，差 ${Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(0)} 點`);
    a = [900, 300]; await run(`const f=forest; let x=f.cam.x,z=f.cam.z; for(let i=0;i<20;i++){ const v=f.view(),p=f.project([x,0,z],v),u=f.project([x+.1,0,z],v),w=f.project([x,0,z+.1],v),a=(u[0]-p[0])*10,b=(w[0]-p[0])*10,c=(u[1]-p[1])*10,d=(w[1]-p[1])*10,k=a*d-b*c,X=900-p[0],Y=300-p[1]; x+=(d*X-b*Y)/k; z+=(a*Y-c*X)/k; } window.__g=[x,0,z]`); await drag(900, 300, 1000, 380, { button: 'right', buttons: 2 }); b = await run(`return forest.project(__g,forest.view())`); ok('右鍵拖曳平移，畫面跟著手', near([a[0] + 100, a[1] + 80], b, 16), `移了 ${(b[0] - a[0]).toFixed(0)},${(b[1] - a[1]).toFixed(0)}`);
    await drag(900, 300, 700, 300); b = await state(); ok('拉近時也能轉', Math.abs(b.yaw - 50) < 3 && Math.abs(b.dist - s.dist) < 1);
    a = await run(`const f=forest,v=f.view(); const t=f.trees.map(t=>[t.id,...f.project([t.x,t.body*.5,t.z],v)]).filter(q=>q[1]>500&&q[1]<1300&&q[2]>150&&q[2]<700&&f.hit({clientX:q[1],clientY:q[2]})?.id===q[0])[0]; return t`); await mouse('mousePressed', a[1], a[2]); await mouse('mouseReleased', a[1], a[2]); await wait(900); s = await state(); ok('轉過、拉近後點樹打得開', s.hash.includes(a[0]), s.hash);
    await run(`document.querySelector('#side .scroll, #list, #side')?.scrollTo(0,0)`); const d0 = s.dist; await mouse('mouseWheel', 180, 500, { button: 'none', buttons: 0, deltaX: 0, deltaY: 300 }); await wait(600); s = await state(); ok('在清單上捲動不會縮放', Math.abs(s.dist - d0) < 8);
    for (let i = 0; i < 12; i++) await mouse("mouseWheel", 700, 500, { button: "none", buttons: 0, deltaX: 0, deltaY: 300 }); await wait(1500); s = await state(); ok('拉到最遠回到整座', !s.free && Math.abs(s.dist - s.fit) < 2);
  } else {
    await run(`document.querySelector('#bottom [data-tab=forest]').click()`); await wait(1500);
    const touch = (type, ...p) => send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
    const move = async (from, to) => { await touch('touchStart', ...from); for (let i = 1; i <= 12; i++) await touch('touchMove', ...from.map((p, k) => p.map((v, j) => v + (to[k][j] - v) * i / 12))); await touch('touchEnd'); await wait(900); };
    let a = await state(); await move([[180, 400], [200, 440]], [[90, 300], [290, 540]]); let s = await state(); ok('兩指張開拉近', s.free && s.dist < a.dist * .4 && !s.peek, `距離 ${a.dist.toFixed(0)}→${s.dist.toFixed(0)}`);
    a = s; await move([[150, 400], [220, 400]], [[190, 460], [260, 460]]); s = await state(); ok('兩指一起移動＝平移', Math.hypot(s.x - a.x, s.z - a.z) > 1 && Math.abs(s.dist - a.dist) < 1.5 && Math.abs(s.yaw - a.yaw) < .5);
    await move([[100, 400]], [[250, 400]]); s = await state(); ok('一指拖曳轉圈', Math.abs(s.yaw + 80) < 4 && !s.peek, `${s.yaw.toFixed(0)} 度`);
    a = await run(`const f=forest,v=f.view(); return f.trees.map(t=>[t.id,...f.project([t.x,t.body*.5,t.z],v)]).filter(q=>q[1]>50&&q[1]<330&&q[2]>150&&q[2]<600&&f.hit({clientX:q[1],clientY:q[2]})?.id===q[0])[0]`); await touch('touchStart', [a[1], a[2]]); await touch('touchEnd'); await wait(900); s = await state(); ok('點樹跳出小卡', s.peek);
    await move([[90, 250], [290, 500]], [[180, 370], [195, 385]]); await move([[90, 250], [290, 500]], [[180, 370], [195, 385]]); s = await state(); ok('兩指捏合回到整座', !s.free && Math.abs(s.dist - s.fit) < 2);
  }
};
