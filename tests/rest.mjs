// 休息：沒人碰就不畫；有人施工時每 10 秒跳一下、落地才停；一碰就醒；額度變了會重畫一次。點小屋看得到額度。
// 用法：ACT=$PWD/tests/rest.mjs node tools/chrome.mjs shot build/rest.png 1440 900 light。跑之前先關掉 examples/fake-crew.sh
export default async ({ run, send, wait }) => {
  const say = (ok, ...t) => console.log(ok ? '✓' : '✗', ...t), count = async ms => { await run('window.n=0'); await wait(ms); return run('return window.n'); }, sleepy = async () => { await run('forest.awake=0'); for (let i = 0; i < 100 && !(await run('return !!forest.resting')); i++) await wait(100); return run('return !!forest.resting'); };
  await run(`window.n=0; const f=forest, o=f.onFrame; f.onFrame=v=>{ window.n++; o(v); }; window.quota=f.quota.bind(f); f.quota=()=>{}; f.work=()=>{}; f.crew.set([])`);
  let n; say(await sleepy(), '沒人碰就休息'); n = await count(3000); say(n === 0, `休息時 3 秒畫了 ${n} 張`);
  const t = Date.now(); await run(`forest.crew.set([{ id:'claude-r1', who:'claude', project:forest.trees.find(t=>t.body>2).id, kids:2 }])`); say(!(await run('return forest.resting')), '有人開工就醒來'); await wait(500); say(await sleepy(), `走到定位後又休息（${((Date.now() - t) / 1000).toFixed(1)} 秒）`);
  n = await count(10500); say(n >= 7 && n <= 17, `有人施工時 10 秒畫了 ${n} 張`);
  await wait(500); for (let i = 0; i < 30 && (await run('return forest.count')) < 9; i++) await wait(100); const up = await run(`return Math.max(...[...forest.crew.on.values()].map(m=>m.node.position.y))`); say(up < .001, '停下來時都站在地上');
  await run(`quota([{ who:'claude', rows:[{ label:'5 小時 剩 9%', left:9, when:'23:59' }, { label:'每週 剩 50%', left:50, when:'12/31 23:59' }] }, { who:'codex', rows:[] }])`); say(!(await run('return forest.resting')), '額度變了會重畫'); say(await run(`return forest.homes[0].house.userData.boards.length===2 && forest.room.all.has('board/claude')`), '牌子前後各一片，也登記了位置'); await sleepy();
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 900, y: 500 }); await wait(100); say(!(await run('return forest.resting')), '滑鼠一動就醒來');
  const at = JSON.parse(await run(`await new Promise(r=>setTimeout(r,2500)); const p=forest.plates(forest.view()).find(x=>x[4]==='home/claude'); return JSON.stringify([p[0]+p[2]/2,p[1]+p[3]*.6])`)); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 }); await wait(300); say((await run(`return document.querySelector('#toast.show')?.textContent||''`)).includes('Claude 的小屋'), '點小屋會說明');
};
