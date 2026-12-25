// 用背景 Chrome（暫時的設定檔）開測試森林：量流暢度、截圖、做圖示。先跑 tools/dev.sh。
// 用法：node tools/chrome.mjs fps ｜ shot <檔名.png> [寬 高 light|dark 網址後段] ｜ icon
import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
// 圖示：一棵結滿果實、等著澆水的紙蘋果樹，裁到剛好裝滿
const ICON = `const f=window.forest, p={...JSON.parse(localStorage.getItem('forest-state')).projects.find(p=>p.id==='recipe-box'), group:'軟體', species:'apple', water:'thirsty', thirsty:1, yellow:0, releases:Array(7).fill({}), stage:'fruiting', state:'active', leafy:3};
f.still={matches:true}; f.build([p]); f.pads=[0,0,0,0]; f.select(null); f.trees.forEach(t=>t.h.reset(1)); f.dress.forEach(h=>h.group.visible=false); f.sheets.forEach(m=>m.visible=true); f.fly(p.id); f.wake(); await new Promise(r=>setTimeout(r,900)); const t=f.trees[0], v=f.view(), a=f.project([t.x,0,t.z+1],v), b=f.project([t.x,t.top+.3,t.z],v), h=a[1]-b[1], w=h*1.14; return {x:a[0]-w/2, y:b[1]-w*.05, width:w, height:w};`;
const FPS = `const f=window.forest, go=async(move)=>{let d=0; const o=f.onFrame; f.onFrame=v=>{d++;o(v)}; const t0=performance.now(); while(performance.now()-t0<3000){ if(move){ f.yaw+=2; f.frame(); } await new Promise(r=>requestAnimationFrame(r)); } f.onFrame=o; return (d/3).toFixed(0)}; f.busy=0; return '轉視角：每秒 '+await go(1)+' 張；靜置：每秒 '+(f.busy=0,await go(0))+' 張；蓋房時間 '+window.__papercraft.buildMs+' 毫秒；降畫質 '+(f.slow||0)+' 級；'+f.trees.length+' 棵、點綴 '+f.dress.length`;
const [cmd, out, w = '1440', h = '900', scheme = 'light', tail = ''] = process.argv.slice(2), dir = mkdtempSync(join(tmpdir(), 'forest-')), port = 9300 + process.pid % 500, wait = ms => new Promise(r => setTimeout(r, ms));
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--mute-audio', '--no-first-run', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--remote-debugging-port=' + port, `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
try {
  let tab; for (let i = 0; i < 50 && !tab; i++) { await wait(200); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {} }
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const jobs = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') console.error('錯誤', JSON.stringify(d.params.exceptionDetails).slice(0, 500)); if (d.method === 'Log.entryAdded' || (d.method === 'Runtime.consoleAPICalled' && d.params.type !== 'log')) console.error('訊息', JSON.stringify(d.params.entry?.text || d.params.args.map(a => a.value || a.description)).slice(0, 500)); if (d.id) { jobs.get(d.id)(d.result || d); jobs.delete(d.id); } };
  const send = (method, params = {}) => new Promise(r => { jobs.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async code => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result.value; };
  await send('Runtime.enable'); await send('Log.enable');
  const size = cmd === 'icon' ? [1200, 1200, 1] : [+w, +h, 2];
  await send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: size[2], mobile: size[0] < 768 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: process.env.STILL ? 'reduce' : 'no-preference' }] });
  if (process.env.NOGL) { await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: 'const g=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a)}' }); }
  await send('Page.navigate', { url: (process.env.BASE || 'http://localhost:8893/') + tail }); await wait(400); await run(`${cmd === 'icon' ? "document.body.dataset.tab='forest';" : ''} const t=performance.now(); while(!document.querySelector('#forest.ready') && performance.now()-t<20000) await new Promise(r=>setTimeout(r,50))`); await wait(+(process.env.WAIT || 4500));
  if (cmd === 'fps') console.log(await run(process.env.FPS || FPS));
  if (process.env.ACT) await (await import(process.env.ACT)).default({ send, run, wait, size });   // 用真的滑鼠和觸控事件操作
  if (process.env.RUN) { console.log(await run(process.env.RUN)); await wait(2500); }
  if (process.env.RESIZE) { const [a, b] = process.env.RESIZE.split(',').map(Number); [size[0], size[1]] = [a, b]; await send('Emulation.setDeviceMetricsOverride', { width: a, height: b, deviceScaleFactor: 2, mobile: a < 768 }); await wait(4500); console.log(await run('const f=window.forest; return [`一欄 ${f.plan.n} 棵`, f.trees.length, f.H.hinges.length, f.canvas.clientWidth+`x`+f.canvas.clientHeight].join(` `)')); }
  let box; if (cmd === 'icon') box = await run(`document.querySelectorAll('#side,#bottom,#labels,#tools,#toast,#peek').forEach(e=>e.style.display='none'); ${process.env.ICON || ICON}`), await wait(1500);
  if (cmd !== 'fps') for (const [name, px] of cmd === 'icon' ? [[join(out || 'web', 'icon-512.png'), 1], [join(out || 'web', 'icon-192.png'), 192/512]] : [[out, 1/2]]) {
    const s = await send('Page.captureScreenshot', { format: 'png', clip: cmd === 'icon' ? { ...box, scale: px*512/box.width } : { x: 0, y: 0, width: size[0], height: size[1], scale: px } }); writeFileSync(name, Buffer.from(s.data, 'base64')); console.log(name);
  }
  await send('Browser.close');
} finally { await wait(500); chrome.kill(); await wait(300); rmSync(dir, { recursive: true, force: true }); }
