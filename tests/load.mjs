// 開網頁的時間表：清單出現、森林出現、下載了多少
export default async ({ send, run, wait }) => {
  for (const kind of ['第一次', '第二次']) {
    await send('Page.enable'); if (kind === '第一次') await send('Network.clearBrowserCache');
    if (process.env.LAG) await send('Network.emulateNetworkConditions', { offline: false, latency: +process.env.LAG, downloadThroughput: 2.5e6, uploadThroughput: 1e6 });
    if (kind === '第一次') await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__t={};const go=()=>{const n=performance.now();if(!__t.still&&document.querySelector('#still.on'))__t.still=n;if(!__t.list&&document.querySelector('#list .row'))__t.list=n;if(!__t.forest&&document.querySelector('#forest.ready'))__t.forest=n;if(!__t.forest)requestAnimationFrame(go)};requestAnimationFrame(go)` });
    await send('Page.reload'); await wait(500); await run(`const t=performance.now();while(!(window.__t&&__t.forest)&&performance.now()-t<20000)await new Promise(r=>setTimeout(r,50))`);
    console.log(kind, await run(`const r=performance.getEntriesByType('resource');return JSON.stringify({清單:Math.round(__t.list),靜態圖:Math.round(__t.still||0),森林:Math.round(__t.forest),請求:r.length,KB:Math.round(r.reduce((a,b)=>a+b.transferSize,0)/1024)})`));
  }
};
