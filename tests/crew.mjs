// 機器人測試：先 tools/dev.sh fresh，再開著 examples/fake-crew.sh；ACT=$PWD/tests/crew.mjs node tools/chrome.mjs shot build/crew.png
export default async ({ send, run, wait }) => {
  const ok = (n, g, m = '') => console.log(g ? '✓' : '✗', n, m), st = () => run(`const c=forest.crew; return {on:[...c.on.values()].map(m=>[m.r.id,m.kid,+m.up.toFixed(2)]),out:c.leaving.length,kids:forest.H.scene.children.length,hid:forest.dress.filter(h=>!h.group.visible).length}`);
  ok('一打開就有機器人', (await st()).on.length > 5, `${(await st()).on.length} 片`);
  await run(`window.__w=forest.work.bind(forest); forest.work=()=>{}; __w([])`); await wait(1200); let s = await st(); const kids = s.kids; ok('收工後全部離開', !s.on.length && !s.out && !s.hid);
  await run(`__w([{id:'claude-1',who:'claude',project:'recipe-box',kids:3}])`); await wait(1000); s = await st(); ok('一個機器人帶三個小的', s.on.length === 4 && s.on.filter(m => m[1]).length === 3 && s.on.every(m => m[2] === 1));
  const seen = []; for (let i = 0; i < 24; i++) { seen.push(await run(`const m=[...forest.crew.on.values()][0]; return [m.node.position.x,m.node.position.y,m.node.scale.x]`)); await wait(110); } const span = k => Math.max(...seen.map(p => p[k])) - Math.min(...seen.map(p => p[k])); ok('左右跳', span(0) > .4 && span(1) > .12 && span(2) > 1 && seen.every(p => Math.abs(p[2]) > .18), `左右 ${span(0).toFixed(2)}、離地 ${span(1).toFixed(2)}`);
  await run(`__w([{id:'claude-1',who:'claude',project:'recipe-box',kids:1}])`); await wait(1000); s = await st(); ok('子 agent 做完，小的離開、大的留著', s.on.length === 2 && !s.out && s.kids === kids + 2);
  const p = await run(`const m=[...forest.crew.on.values()][0],a=forest.project([m.at[0],1,m.at[1]],forest.view()); return a`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await wait(700); const h = await run(`return location.hash`); ok('點機器人打開那棵樹', h.includes('recipe-box'), h);
  await run(`__w(Array.from({length:30},(_,i)=>({id:'codex-'+i,who:'codex',project:i%3?'cabin':null,kids:20})))`); await wait(1000); s = await st(); ok('再多也有上限', s.on.length === 14 * 9, `${s.on.length} 片`);
};
