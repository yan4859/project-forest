// 解析度：電視那種 1 倍螢幕再慢也不降；Retina 慢了會降（最低 1 倍），順了自己升回來，每降一次等更久才再試。
// 用法：ACT=$PWD/tests/grain.mjs node tools/chrome.mjs shot build/grain.png 1280 720 light '?show'
export default async ({ run, send, wait }) => {
  const say = (ok, ...t) => console.log(ok ? '✓' : '✗', ...t), look = async () => JSON.parse(await run('const c=forest.canvas; return JSON.stringify({ w:c.width, slow:forest.slow, hold:forest.hold, late:Math.round(forest.retry-performance.now()) })'));
  const screen = async k => { await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: k, mobile: false }); await run(`dispatchEvent(new Event('resize')); Object.assign(forest,{ eased:0, retry:0, hold:60000 })`); await wait(1500); };
  const busy = (ms, lag) => run(`const end=performance.now()+${ms}; await new Promise(done=>{ (function go(){ const t=performance.now(); if(t>end) return done(); forest.wake(); while(performance.now()-t<${lag}); requestAnimationFrame(go) })() })`);   // 一直有東西在更新；lag 是每張故意拖幾毫秒
  await run('forest.pace=16; forest.last=performance.now()+3000; forest.wake()'); await wait(500); const p = await run('return forest.pace'); say(p > 5, `剛載入卡住、時間差是負的：不算進去（平均 ${p.toFixed(1)} 毫秒）`);
  await screen(1); let a = await look(); say(a.w === 1280, `1 倍螢幕：畫布 ${a.w}`); await busy(6000, 45); a = await look(); say(a.w === 1280 && a.slow === 0, `1 倍螢幕拖慢 6 秒：還是 ${a.w}`);
  await screen(2); a = await look(); say(a.w === 2560, `2 倍螢幕：畫布 ${a.w}`); await busy(7000, 45); a = await look(); say(a.w === 1280 && a.slow === 2, `2 倍螢幕拖慢 7 秒：降到 ${a.w}`); say(a.hold === 240000 && a.late > 100000, `降了兩次，要等 ${Math.round(a.late / 1000)} 秒才再試`);
  await busy(5000, 0); a = await look(); say(a.slow === 2, '時間還沒到，順了也先不升');
  await run('forest.retry=0'); await busy(5000, 0); a = await look(); say(a.slow === 1 && a.w > 1280, `時間到了又順：升到 ${a.w}`); await run('forest.retry=0'); await busy(5000, 0); a = await look(); say(a.slow === 0 && a.w === 2560, `再升回 ${a.w}`);
  await busy(5000, 45); await run('forest.retry=0'); await busy(4000, 45); a = await look(); say(a.slow > 0, `還是慢：不升（${a.w}）`);
};
