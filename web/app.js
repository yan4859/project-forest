const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const STAGE = { seed: '種子', sprout: '幼苗', sapling: '小樹', tree: '大樹', fruiting: '結果' };
const STAGE_NOTE = { seed: '只有構想', sprout: '剛開始', sapling: '開發中', tree: '可以用了', fruiting: '正式版' };
const STATE = { active: '進行中', maintain: '維護中', paused: '暫停', stopped: '放棄' };
const KIND = { verify: '請你驗收', answer: '請你回答', do: '請你動手', guide: '請你一步一步跟', wait: '等東西到' };
const DEFAULT_OPTIONS = { verify: ['正常', '有問題'], do: ['做好了'], guide: ['可以開始', '先放著'], wait: ['到了'], answer: [] };
const GROUPS = ['家裡', '裝置', '軟體', '研究', '學習', '構想'];
const wide = matchMedia('(min-width:900px)');

let work = [];                                            // 現在誰在哪棵樹施工：[{ id, who, project }]
// 伺服器把現在的資料直接放在網頁裡，不用再問一次；still 是伺服器先畫好的森林圖，snap 是伺服器正在叫這一頁畫那張圖
const boot = JSON.parse($('#boot')?.textContent || '{}'), snap = boot.snap; work = boot.work || [];
let data = boot.state || null, open = null, list = 'water', query = '', forest = null, offline = false, busy = false, seen = null;
const drafts = JSON.parse(localStorage.getItem('forest-drafts') || '{}');       // 還沒送出的字：重新整理、斷線都還在
const keep = () => localStorage.setItem('forest-drafts', JSON.stringify(drafts));
const byId = id => data?.projects.find(p => p.id === id);
const day = s => new Date(s.slice(0, 10) + 'T00:00');
function when(s) {
  if (!s) return ''; const n = Math.round((new Date(new Date().toDateString()) - day(s)) / 864e5), d = day(s);
  if (n === 0) return s.length > 10 ? `今天 ${s.slice(11)}` : '今天'; if (n === 1) return '昨天'; if (n > 1 && n < 7) return `${n} 天前`;
  return d.getFullYear() === new Date().getFullYear() ? `${d.getMonth() + 1}/${d.getDate()}` : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 4200); }
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

// ---- 要花他多久（跟 cli/forest 的 span 同一套寫法）----
const LONG = 30;                                           // 一次要坐下來這麼多分鐘以上，就標成需要排時間
const span = (low, high) => { const one = n => n < 88 ? [n <= 20 ? n : Math.round(n / 5) * 5, '分鐘'] : [Math.round(n / 30) / 2, '小時'], [a, ua] = one(low), [b, ub] = one(high); return ua !== ub ? `${a} ${ua}–${b} ${ub}` : a === b ? `${b} ${ub}` : `${a}–${b} ${ub}`; };
const took = t => span(t.low * t.times, t.high * t.times);
const mins = t => t ? `<small class="mins ${t.high >= LONG ? 'long' : ''}">${took(t)}</small>` : '';
const sum = m => m?.high ? `約 ${span(m.low, m.high)}${m.missing ? `（${m.missing} 件還沒估）` : ''}` : '';
const add = ms => ms.reduce((s, m) => ({ low: s.low + (m?.low || 0), high: s.high + (m?.high || 0), missing: s.missing + (m?.missing || 0) }), { low: 0, high: 0, missing: 0 });

// ---- 跟伺服器拿資料、送出 ----
async function refresh(force) {
  if (snap) return;                                        // 在畫圖：不要把當下的機器人畫進去
  try {
    if (!force && data) { const r = await (await fetch('/api/rev', { signal: AbortSignal.timeout(8000) })).json(); crew(r.work || []); if (r.rev === data.rev) { if (offline) { offline = false; render(); } return; } }
    const r = await fetch('/api/state', { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(r.status);
    data = await r.json(); offline = false; localStorage.setItem('forest-state', JSON.stringify(data)); render();
  } catch (e) {
    if (!data) { const old = localStorage.getItem('forest-state'); if (old) data = JSON.parse(old); }
    offline = true; crew([]); render();
  }
}
const WHO = { claude: 'Claude', codex: 'Codex' };
function crew(now) { if (JSON.stringify(now) === JSON.stringify(work)) return; work = now; forest?.work(work); if (data) { renderList(); renderDetail(); } }
const kids = rs => { const n = rs.reduce((s, r) => s + (r.kids || 0), 0); return n ? `<b title="另外開了 ${n} 個子 Agent">＋${n}</b>` : ''; };
const robots = rs => rs.map(r => `<i class="robot-${r.who}" title="${WHO[r.who]}">${icon('robot')}</i>`).join(''), building = id => { const rs = work.filter(r => r.project === id); return rs.length ? `<span class="tag t-work">${robots(rs)}施工中${kids(rs)}</span>` : ''; };
function workLine() {                                       // 「施工中：食譜盒、星圖」；同一個專案有幾個 Agent 就有幾個圖示
  if (!work.length) return ''; const by = new Map(); for (const r of work) { const p = byId(r.project), k = p?.id || ''; if (!by.has(k)) by.set(k, { name: p ? p.name : '看不出是哪個專案', rs: [] }); by.get(k).rs.push(r); }
  return [...by].sort((a, b) => !a[0] - !b[0]).map(([, v]) => robots(v.rs) + ' ' + esc(v.name) + kids(v.rs)).join('、');
}
async function send(op) {
  if (busy) return false; busy = true;
  try {
    const r = await fetch('/api/op', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forest': '1' }, body: JSON.stringify({ id: uid(), ...op }), signal: AbortSignal.timeout(12000) }), out = await r.json();
    if (!r.ok) { toast(out.error); return false; }
    return true;
  } catch { toast('沒送出去：連不上伺服器。你寫的還在，等一下再按一次。'); return false; }
  finally { busy = false; }
}

// ---- 清單 ----
const badges = p => building(p.id) + (p.thirsty ? `<span class="tag t-water">${icon('drop')}等你 ${p.thirsty}</span>` : '') + (p.watered ? `<span class="tag t-wet">${icon('can')}已澆水</span>` : '') + (p.yellow ? `<span class="tag t-leaf">${icon('leaf')}${p.yellow}</span>` : '');
const row = (p, body) => `<button type="button" class="row" data-open="${p.id}" aria-current="${p.id === open}"><b><span>${esc(p.name)}</span>${badges(p)}</b>${body}</button>`;
function renderList() {
  const ps = data.projects, thirsty = ps.filter(p => p.thirsty).sort((a, b) => (oldest(a) < oldest(b) ? 1 : -1)), wet = ps.filter(p => p.watered), wait = ps.filter(p => p.waiting);
  const n = thirsty.reduce((s, p) => s + p.thirsty, 0);
  const all = sum(add(thirsty.map(p => p.minutes)));
  $('#summary').innerHTML = n ? `${thirsty.length} 棵樹等你澆水，共 ${n} 件事${all ? `<span class="all">${icon('clock')}全部做完${all}</span>` : ''}` : '沒有樹在等你';
  $('#summary').innerHTML += work.length ? `<span class="work"><span>施工中：${workLine()}</span></span>` : '';
  document.title = n ? `（${n}）專案森林` : '專案森林';
  let html = offline ? `<p id="stale">連不上伺服器，這是 ${esc(when(data.at))} 的資料。連上之後會自己更新。</p>` : '';
  if (list === 'water') {
    html += thirsty.length ? thirsty.map(p => row(p, `<ul>${p.waters.filter(w => w.status === 'open' && w.kind !== 'wait').map(w => `<li>${icon('drop')}<span>${esc(w.title)}</span>${mins(w.time)}</li>`).join('')}</ul>`)).join('') : '<p class="empty">沒有事情在等你。有需要你驗收、回答或動手的，會出現在這裡。</p>';
    if (wet.length) html += '<h2>已澆水，等下次開工</h2>' + wet.map(p => row(p, `<small class="clip">${esc(p.waters.filter(w => w.status === 'watered').map(w => `${w.title}：${w.answer}`).join('\n'))}</small>`)).join('');
    if (wait.length) html += '<h2>等東西到，現在不用處理</h2>' + wait.map(p => row(p, `<small>${esc(p.waters.filter(w => w.status === 'open' && w.kind === 'wait').map(w => w.title).join('、'))}</small>`)).join('');
  } else {
    const q = query.trim().toLowerCase(), hit = p => !q || [p.name, p.id, p.summary, p.now, ...(p.aliases || []), ...p.parts.map(x => x.name)].join(' ').toLowerCase().includes(q);
    html += `<input type="search" data-key="search" placeholder="找專案" aria-label="找專案" value="${esc(query)}">`;
    for (const g of GROUPS) { const rows = ps.filter(p => p.group === g && hit(p)).sort((a, b) => (a.state === 'paused') - (b.state === 'paused') || (a.updated < b.updated ? 1 : -1)); if (rows.length) html += `<h2>${g}</h2>` + rows.map(p => row(p, p.stage === 'seed' ? `<small class="clip">${esc(p.summary)}</small>` : `<small>${p.state === 'active' ? '' : STATE[p.state] + '・'}${STAGE[p.stage]}・${esc(when(p.updated))}更新</small>`)).join(''); }
    if (q && !ps.some(hit)) html += `<p class="empty">找不到「${esc(query)}」。</p>`;
  }
  swap($('#list'), html);
}
const oldest = p => Math.max(...p.waters.filter(w => w.status === 'open' && w.kind !== 'wait').map(w => +new Date(w.asked)));

// 換掉內容，但保留捲動位置和正在打字的那一格
function swap(el, html) {
  if (el.last === html) return; el.last = html;
  const f = el.contains(document.activeElement) ? document.activeElement : null, key = f?.dataset.key, pos = f?.selectionStart, end = f?.selectionEnd, top = el.scrollTop, opened = [...el.querySelectorAll('details[open]')].map(d => d.dataset.id);
  el.innerHTML = html; opened.forEach(id => el.querySelector(`details[data-id="${id}"]`)?.setAttribute('open', '')); el.scrollTop = top;
  if (key) { const g = [...el.querySelectorAll('[data-key]')].find(x => x.dataset.key === key); if (g) { g.focus({ preventScroll: true }); if (pos != null && g.setSelectionRange) try { g.setSelectionRange(pos, end); } catch {} } }
}

// ---- 一棵樹的內容 ----
function waterCard(p, w) {
  const key = `${p.id}/${w.id}`, d = drafts[key] || {}, options = w.options.length ? w.options : DEFAULT_OPTIONS[w.kind], later = w.kind === 'wait';
  if (w.status === 'watered') return `<div class="water wet"><span class="kind">已澆水・${esc(when(w.watered))}</span><h3>${esc(w.title)}</h3><p>你的回答：${esc(w.answer)}</p><div class="act"><span class="why">下次開工時 Agent 會先讀到。</span><button type="button" class="plain" data-undo="${w.id}">收回，重新回答</button></div></div>`;
  return `<div class="water ${later ? 'later' : ''}"><span class="kind">${KIND[w.kind]}・${esc(when(w.asked))}</span><h3>${esc(w.title)}</h3>${w.time ? `<p class="time ${w.time.high >= LONG ? 'long' : ''}">${icon('clock')}<span>約 ${took(w.time)}${w.time.times > 1 ? `，分 ${w.time.times} 次、每次 ${span(w.time.low, w.time.high)}` : ''}${w.time.note ? `<small>${esc(w.time.note)}</small>` : ''}</span></p>` : later ? '' : '<p class="time none">Agent 還沒估要花你多久</p>'}${w.detail ? `<p>${linkify(w.detail)}</p>` : ''}
    ${options.length ? `<div class="options">${options.map(o => `<button type="button" data-option="${esc(o)}" data-water="${w.id}" data-key="${key}/${esc(o)}" aria-pressed="${d.option === o}">${esc(o)}</button>`).join('')}</div>` : ''}
    <textarea data-key="${key}" data-draft="${w.id}" aria-label="${esc(w.title)}：你的回答" placeholder="${options.length ? '想補充的（可以不寫）' : '寫下你的回答'}">${esc(d.text)}</textarea>
    <div class="act"><button type="button" class="go" data-send="${w.id}" ${d.option || d.text?.trim() ? '' : 'disabled'}>${icon(later ? 'can' : 'drop')}${later ? '告訴 Agent' : '澆水'}</button></div></div>`;
}
const linkify = s => esc(s).replace(/https?:\/\/[^\s，。；、（）()「」]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
function renderDetail() {
  const p = byId(open), el = $('#detail'); document.body.classList.toggle('open', !!p); el.hidden = !p; if (!p) { el.last = null; return; }
  const pend = p.waters.filter(w => w.status !== 'used'), order = { open: 0, watered: 1 }, waters = pend.sort((a, b) => (a.kind === 'wait') - (b.kind === 'wait') || order[a.status] - order[b.status]);
  const todo = p.plan.filter(s => s.status !== 'done').sort((a, b) => (a.status === 'todo') - (b.status === 'todo')), done = p.plan.filter(s => s.status === 'done').reverse();
  const bad = p.issues.filter(i => i.status === 'open'), fixed = p.issues.filter(i => i.status !== 'open').reverse(), git = p.git, step = s => `<li class="${s.status}"><i></i><span>${esc(s.text)}${s.time && s.status !== 'done' ? `<small class="need">${icon('clock')}要你約 ${took(s.time)}${s.time.times > 1 ? `，分 ${s.time.times} 次` : ''}${s.time.note ? '，' + esc(s.time.note) : ''}</small>` : ''}</span></li>`;
  const logs = p.log.map(x => `<li><time>${esc(when(x.at))}</time><span>${esc(x.text)}</span></li>`), report = drafts[`${p.id}/report`]?.text || '';
  const wasOpen = el.dataset.id === p.id; el.dataset.id = p.id;
  if (!wasOpen) el.last = null;
  swap(el, `<header><div><h1>${esc(p.name)}</h1><button type="button" class="icon" data-close aria-label="關閉">${icon('x').replace('<svg', '<svg class="shut"')}${icon('back').replace('<svg', '<svg class="back"')}</button></div>
    <div class="tags">${building(p.id)}<span class="tag">${STAGE[p.stage]}・${STAGE_NOTE[p.stage]}</span>${p.stage === 'seed' ? '' : `<span class="tag ${p.state === 'paused' ? 't-snow' : ''}">${STATE[p.state]}</span>`}${p.tier && p.tier !== '未定' ? `<span class="tag">等級：${esc(p.tier)}</span>` : ''}${p.releases.length ? `<span class="tag t-fruit">${icon('apple')}${p.releases.length}</span>` : ''}${p.yellow ? `<span class="tag t-leaf">${icon('leaf')}${p.yellow}</span>` : ''}</div></header>
    <p class="lead">${esc(p.summary)}</p>
    ${waters.length ? `<section><h2>${p.thirsty ? '等你澆水' : p.watered ? '你澆的水' : '等東西到'}${p.thirsty > 1 && sum(p.minutes) ? `<small>${sum(p.minutes)}</small>` : ''}</h2>${waters.map(w => waterCard(p, w)).join('')}</section>` : ''}
    <section><h2>目前狀況</h2><p>${linkify(p.now || '還沒有寫。')}</p>${p.links.length ? `<div class="links">${p.links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('')}</div>` : ''}</section>
    ${p.parts.length ? `<section><h2>${p.kind === 'great' ? '樹枝：各個服務' : '這叢裡有'}</h2><ul class="steps">${p.parts.map(x => `<li class="${x.ok === false ? '' : 'done'}" style="color:var(--ink)"><i></i><span>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : `<b>${esc(x.name)}</b>`}${x.note ? `<small class="muted" style="display:block">${esc(x.note)}</small>` : ''}</span></li>`).join('')}</ul></section>` : ''}
    <section><h2>工作計畫</h2>${todo.length ? `<ul class="steps">${todo.map(step).join('')}</ul>` : `<p class="muted">${p.state === 'active' ? '沒有排下一步。' : p.stage === 'seed' ? '還沒開工，沒有計畫。' : '目前沒有要做的事。'}</p>`}${done.length ? `<details data-id="done"><summary>已完成 ${done.length} 步</summary><ul class="steps">${done.map(step).join('')}</ul></details>` : ''}</section>
    <section><h2>問題</h2>${bad.length ? `<ul class="leaves">${bad.map(i => `<li>${icon('leaf')}<span class="pre">${esc(i.text)}<small>${i.by === '你' ? '你回報' : 'Agent 發現'}・${esc(when(i.at))}</small></span></li>`).join('')}</ul>` : '<p class="muted">沒有還沒解決的問題。</p>'}
      ${fixed.length ? `<details data-id="fixed"><summary>已解決 ${fixed.length} 個</summary><ul class="leaves">${fixed.map(i => `<li class="fixed">${icon('leaf')}<span class="pre">${esc(i.text)}<small>${esc(when(i.fixed))}修好${i.fix ? `：${esc(i.fix)}` : ''}</small></span></li>`).join('')}</ul></details>` : ''}
      <textarea data-key="${p.id}/report" data-draft="report" aria-label="回報問題" placeholder="發現問題？寫下你看到什麼">${esc(report)}</textarea><div class="act"><button type="button" class="plain" data-report ${report.trim() ? '' : 'disabled'}>回報問題</button></div></section>
    ${p.releases.length ? `<section><h2>交付過的版本</h2><ul class="fruits">${[...p.releases].reverse().map(r => `<li><time>${esc(when(r.at))}</time><span><b>${esc(r.version)}</b><br>${esc(r.notes)}</span></li>`).join('')}</ul></section>` : ''}
    <section><h2>更新記錄</h2>${logs.length ? `<ul class="log">${logs.slice(0, 6).join('')}</ul>${logs.length > 6 ? `<details data-id="log"><summary>更早的 ${logs.length - 6} 筆</summary><ul class="log">${logs.slice(6).join('')}</ul></details>` : ''}` : '<p class="muted">還沒有記錄。</p>'}</section>
    <section><h2>檔案與 Git</h2><dl class="facts">${p.path ? `<dt>位置</dt><dd><code>${esc(p.path)}</code></dd>` : ''}${p.read_first ? `<dt>先讀</dt><dd>${esc(p.read_first)}</dd>` : ''}${git ? `<dt>分支</dt><dd><code>${esc(git.branch)}</code></dd><dt>提交</dt><dd>共 ${git.commits} 次，最近 30 天 ${git.commits_30d} 次</dd>${git.tags?.length ? `<dt>標籤</dt><dd>${git.tags.map(esc).join('、')}</dd>` : ''}<dt>還沒提交</dt><dd>${git.dirty ? `${git.dirty} 個檔案` : '沒有'}</dd><dt>遠端</dt><dd>${git.remote ? '有' : '沒有，只在這台電腦'}</dd>` : p.path ? '<dt>Git</dt><dd>沒有用 Git</dd>' : '<dt>位置</dt><dd>還沒有資料夾</dd>'}</dl>
      ${git?.recent?.length ? `<details data-id="git"><summary>最近 ${git.recent.length} 次提交</summary><ul class="log">${git.recent.map(c => `<li><time>${esc(when(c.at))}</time><span>${esc(c.text)} <code class="muted">${esc(c.hash)}</code></span></li>`).join('')}</ul></details>` : ''}</section>`);
  if (!wasOpen) el.scrollTop = 0;
}

// ---- 森林 ----
const labels = new Map(); let names = [];
function label(t, mini) {                                   // 一棵樹的名字牌；先畫好的圖和立體森林共用同一塊，接手時不會閃
  let l = labels.get(t.id); if (!l) { l = document.createElement('span'); $('#labels').append(l); labels.set(t.id, l); }
  const k = `${t.p.name}|${t.p.water}|${t.p.thirsty}|${t.id === open}|${mini}`; if (l.k !== k) { l.k = k; l.className = t.p.water + (t.id === open ? ' on' : ''); l.innerHTML = (t.p.thirsty ? icon('drop') + t.p.thirsty + ' ' : t.p.water === 'watered' ? icon('can') : '') + (mini ? '' : esc(t.p.name)); l.w = l.offsetWidth; l.h = l.offsetHeight; }
  return l;
}
function zoneLabel(name) { const id = 'zone/' + name; let l = labels.get(id); if (!l) { l = document.createElement('span'); l.className = 'zone'; l.textContent = name; $('#labels').append(l); labels.set(id, l); l.w = l.offsetWidth; l.h = l.offsetHeight; } return l; }
function place(view) {
  const low = wide.matches ? 60 : 116, high = wide.matches ? 4 : 84, box = [], pad = wide.matches ? [372, document.body.classList.contains('open') ? 488 : 8] : [4, 4], rank = t => (t.id === open || t.id === peeked ? 0 : work.some(r => r.project === t.id) ? .5 : t.p.water === 'thirsty' ? 1 : t.p.water === 'watered' ? 2 : t.p.yellow ? 3 : t.p.stage === 'seed' ? 6 : t.p.state === 'paused' ? 5 : 4);
  for (const m of forest.crew?.on.values() || []) {       // 機器人站的地方不放別的名字；點它等於點那棵樹
    if (!m.at || m.kid) continue; const a = forest.project([m.at[0], 0, m.at[1]], view), b = forest.project([m.at[0], 1.7, m.at[1]], view); if (a && b) { const w = view.k / a[2] * 1.7; box.push([a[0] - w / 2, b[1], w, a[1] - b[1], m.r.project]); }
  }
  for (const t of [...forest.trees].sort((a, b) => rank(a) - rank(b))) {
    const mini = !!(view.far && t.id !== peeked && t.p.thirsty), l = label(t, mini);
    const front = work.some(r => r.project === t.id) ? (t.body < 3 ? 1.6 : 3) : 0, a = forest.cam.yaw * Math.PI / 180, s = forest.project([t.x + Math.sin(a) * front, t.y - .1, t.z + Math.cos(a) * front], view), far = rank(t) > 3 && view.far; let show = s && !far;
    if (show) { const x = s[0] - l.w/2, y = s[1] + 4; show = x > pad[0] && x + l.w < view.w - pad[1] && y > high && y + l.h < view.h - low && !((view.near || rank(t) > 2) && t.id !== open && t.id !== peeked && forest.covered(s[0], y + l.h/2, s[2], t.id, view)) && !box.some(b => x < b[0] + b[2] + 3 && x + l.w + 3 > b[0] && y < b[1] + b[3] + 2 && y + l.h + 2 > b[1]); if (show) { box.push([x, y, l.w, l.h, t.id]); l.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } }
    l.style.visibility = show ? 'visible' : 'hidden'; l.at = show && [s[0], s[1] + 4, mini];
  }
  for (const z of forest.zones) {                          // 各區的名字：放在那一區的邊上
    const l = zoneLabel(z.name);
    let show = false, x, y;                                // 放不下（出畫面、撞到別的名字）就換一個邊
    for (const [zx, zz] of z.spots) { const s = forest.project([zx, .4, zz], view); if (!s) continue; x = s[0] - l.w/2; y = s[1] - l.h/2; if (x > pad[0] && x + l.w < view.w - pad[1] && y > high && y + l.h < view.h - low && !box.some(b => x < b[0] + b[2] && x + l.w > b[0] && y < b[1] + b[3] && y + l.h > b[1])) { show = true; box.push([x, y, l.w, l.h]); break; } }
    if (show) l.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; l.at = show && [x + l.w/2, y]; l.style.visibility = show ? 'visible' : 'hidden';
  }
  names = box;
  for (const [id, l] of labels) if (!id.startsWith('zone/') && !byId(id)) { l.remove(); labels.delete(id); }
}
// ---- 還沒算好之前：先放伺服器畫好的圖。名字、水滴用現在的資料，點樹打得開；轉動和縮放等接手後才有 ----
const viewNow = () => `${innerWidth}x${innerHeight}x${matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'}`;
let still = null;
function showStill(s) {
  if (!s || still || forest?.drawn) return; const k = Math.max(innerWidth / s.w, innerHeight / s.h), ox = (innerWidth - s.w * k) / 2, oy = 0, at = (l, x, y) => { l.style.transform = `translate(${(x * k + ox - l.w / 2).toFixed(1)}px,${(y * k + oy).toFixed(1)}px)`; l.style.visibility = 'visible'; };
  still = new Image(); still.id = 'still'; still.alt = ''; still.src = s.url; still.style.cssText = `left:${ox}px;top:${oy}px;width:${s.w * k}px;height:${s.h * k}px`; still.onload = () => still?.classList.add('on'); still.onerror = () => { still?.remove(); }; $('#stage').prepend(still);
  for (const [id, , , , a] of s.trees || []) { const p = byId(id); if (p && a) at(label({ id, p }, a[2] && !!p.thirsty), a[0], a[1]); }
  for (const [name, a] of s.zones || []) if (a) at(zoneLabel(name), a[0], a[1]);
  still.onclick = e => { let best = null, near = 1; for (const [id, x, y, r] of s.trees || []) { const d = Math.hypot(e.clientX - x * k - ox, e.clientY - y * k - oy) / (r * k); if (d < near && byId(id)) { near = d; best = id; } } pick(best); };
}
const pick = id => wide.matches ? (id && (route.pushed = true), go(id)) : peek(id);
const takeOver = () => { const s = still; if (!s) return; still = null; $('#stage').prepend(s); s.onclick = null; setTimeout(() => s.remove(), 700); };   // 立體的在上面淡入，圖墊在下面再收掉
// 伺服器自己開這一頁來畫圖：等畫面定住，連同每棵樹的位置一起交回去
async function handIn() {
  await new Promise(r => setTimeout(r, 1500)); const image = await new Promise(done => { const old = forest.onFrame; forest.onFrame = v => { old(v); forest.onFrame = old; forest.canvas.toBlob(b => { const f = new FileReader(); f.onload = () => done(f.result); f.readAsDataURL(b); }, 'image/webp', .7); }; forest.wake(); });
  const v = forest.view(), n = x => Math.round(x * 10) / 10, trees = forest.trees.map(t => { const a = forest.project([t.x, t.body * .5, t.z], v), at = labels.get(t.id)?.at; return [t.id, n(a[0]), n(a[1]), n(Math.max(16, Math.max(t.wide, t.body * .5) * v.k / a[2])), at ? [n(at[0]), n(at[1]), at[2]] : null]; }), zones = forest.zones.map(z => { const at = labels.get('zone/' + z.name)?.at; return [z.name, at ? at.map(n) : null]; });
  await fetch('/api/still', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forest': '1' }, body: JSON.stringify({ token: snap.token, image, trees, zones }) });
}
let peeked = null;
function peek(id) { peeked = id; const p = id && byId(id), el = $('#peek'); el.hidden = !p; if (p) { el.innerHTML = `<b><span>${esc(p.name)}</span>${badges(p)}</b><small>${p.stage === 'seed' ? '種子・' + esc(p.summary) : `${STAGE[p.stage]}・${STATE[p.state]}・${esc(when(p.updated))}更新`}${sum(p.minutes) ? '・等你的事' + sum(p.minutes) : ''}</small><em>打開</em>`; forest?.select(id); forest?.fly(id); } else if (forest) forest.select(open); }
function inset() { if (forest) { forest.inset = wide.matches ? [16, open ? 480 : 8, 60, 372] : [82, 4, 118, 4]; forest.paused = !wide.matches && (document.body.dataset.tab !== 'forest' || !!open); } }

function render() {
  if (!data) { $('#summary').textContent = '連不上伺服器。確認它有在跑、這台裝置有開 Tailscale，再重新整理。'; return; }
  renderList(); renderDetail(); inset();
  const sig = JSON.stringify(data.projects.map(p => [p.id, p.group, p.kind, p.species, p.stage, p.state, p.water, p.yellow, p.leafy, p.releases.length, p.parts]));
  if (forest?.models && sig !== seen) { seen = sig; forest.build(data.projects); }
  if (forest) forest.select(open || peeked);
}
function route() {
  const id = decodeURIComponent((location.hash.match(/^#\/p\/(.+)$/) || [])[1] || ''), next = byId(id) ? id : null, changed = next !== open; open = next; if (!data) return;
  render(); if (changed) { if (open) { peeked = null; $('#peek').hidden = true; if (wide.matches) forest?.fly(open); $('#detail').focus({ preventScroll: true }); } else if (wide.matches) forest?.resetView(); }
}
const go = id => { if (id) location.hash = `#/p/${id}`; else if (open) history.length > 1 && route.pushed ? history.back() : (location.hash = '#/'); };
function tab(t) { document.body.dataset.tab = t; if (t !== 'forest') list = t; document.querySelectorAll('#bottom button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === t)); document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.list === list)); if (data) renderList(); if (forest) { inset(); if (!forest.shown && t === 'forest') { forest.shown = true; forest.home(true); } } }

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, p = byId(open);
  if (d.open) { route.pushed = true; return go(d.open); }
  if ('close' in d) return go(null);
  if (d.list) return tab(d.list); if (d.tab) return tab(d.tab);
  if (b.id === 'whole') { peek(null); return forest?.resetView(); }
  if (b.id === 'sound') return hear(b.getAttribute('aria-pressed') !== 'true');
  if (b.id === 'peek') { route.pushed = true; return go(peeked); }
  if (b.id === 'help') { const l = $('#legend'); l.hidden = !l.hidden; return b.setAttribute('aria-expanded', !l.hidden); }
  if (!p) return;
  if (d.option != null) { const k = `${p.id}/${d.water}`, x = drafts[k] ||= {}; x.option = x.option === d.option ? '' : d.option; keep(); return renderDetail(); }
  if (d.send) {
    const k = `${p.id}/${d.send}`, x = drafts[k] || {}, answer = [x.option, x.text?.trim()].filter(Boolean).join('：'); if (!answer) return; b.disabled = true;
    if (await send({ op: 'water.answer', project: p.id, item: d.send, answer })) { delete drafts[k]; keep(); await refresh(true); toast('澆好了。下次開工時 Agent 會先讀到。'); } else b.disabled = false;
  } else if (d.undo) { b.disabled = true; const w = p.waters.find(w => w.id === d.undo); if (await send({ op: 'water.undo', project: p.id, item: d.undo })) { drafts[`${p.id}/${d.undo}`] = { text: w.answer }; keep(); await refresh(true); } else b.disabled = false; }
  else if ('report' in d) { const k = `${p.id}/report`, text = drafts[k]?.text?.trim(); if (!text) return; b.disabled = true; if (await send({ op: 'issue.add', project: p.id, text, by: 'you' })) { delete drafts[k]; keep(); await refresh(true); toast('記下來了，樹上多一片黃葉。修好會變回綠色。'); } else b.disabled = false; }
});
document.addEventListener('input', e => {
  const t = e.target; if (t.dataset.key === 'search') { query = t.value; $('#list').last = null; return renderList(); }
  if (t.dataset.draft) { const x = drafts[t.dataset.key] ||= {}; x.text = t.value; keep(); const box = t.closest('.water,section'), b = box.querySelector('[data-send],[data-report]'); if (b) b.disabled = !(x.option || x.text.trim()); $('#detail').last = null; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#legend').hidden) $('#help').click(); else if (open) go(null); } });
addEventListener('hashchange', route); wide.addEventListener('change', () => { render(); forest?.home(true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden) refresh(); }, 5000);

$('#legend').innerHTML = `<h2 style="font-size:16px">怎麼看</h2><dl>
  <dt>樹的大小</dt><dd>做到哪個階段：種子、幼苗、小樹、大樹、結果</dd><dt>葉子多寡</dt><dd>最近 30 天更新得多不多</dd><dt style="color:var(--water)">水滴</dt><dd>在等你驗收、回答或動手</dd><dt>多久</dt><dd>Agent 估的、你要親自花的時間；黃底的一次要 30 分鐘以上</dd><dt style="color:var(--wet)">澆水壺</dt><dd>你澆過水了，等下次開工</dd>
  <dt style="color:var(--leaf)">黃葉</dt><dd>一片是一個還沒解決的問題</dd><dt style="color:var(--fruit)">果實</dt><dd>一顆是交付過的一版</dd><dt>燈籠</dt><dd>大樹（一個專案管很多東西）底下的一個服務，壞了就不亮</dd><dt>機器人</dt><dd>Agent 正在做這個專案：橘眼睛是 Claude，藍眼睛是 Codex；站在路口的，看不出在做哪一個。旁邊的小機器人是它開的子 Agent，清單上寫成「＋幾個」</dd><dt>積雪</dt><dd>暫停中</dd><dt>樹樁</dt><dd>放棄了</dd></dl><p class="muted" style="margin-top:10px">${matchMedia('(pointer:coarse)').matches ? '點樹，鏡頭會靠過去。一指拖曳轉圈，兩指縮放和移動。' : '點樹或名字，鏡頭會靠過去。拖曳轉圈，滾輪縮放，右鍵或按住 Shift 拖曳可以移動。'}按「看整座森林」回到原位。</p><p class="muted">紙雕做法來自 papercraft（MIT 授權）。</p>`;
const hear = on => { localStorage.setItem('forest-sound', on ? '1' : ''); $('#sound').textContent = on ? '紙聲：開' : '紙聲：關'; $('#sound').setAttribute('aria-pressed', !!on); forest?.setSound(on); };
tab(snap && !wide.matches ? 'forest' : 'water');
if (!data) await refresh(true); route();
if (!snap) {
  document.cookie = `view=${viewNow()}; path=/; max-age=31536000; SameSite=Lax`; showStill(boot.still);
  fetch('/api/view', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forest': '1' }, body: JSON.stringify({ view: viewNow() }) }).then(r => r.json()).then(r => showStill(r.still)).catch(() => {});
  if (boot.still) await still.decode().catch(() => {}); await new Promise(r => requestAnimationFrame(() => setTimeout(r)));   // 清單和圖先畫出來，才開始算立體的
}
try {
  const { Forest, fibre } = await import('./scene.js'); document.documentElement.style.setProperty('--fibre', `url(${fibre()})`);
  forest = new Forest($('#stage'), { onPick: pick, onFrame: v => { if (still) takeOver(); v.far = forest.cam.near < .5 && !wide.matches; v.near = forest.cam.near > .5; place(v); } });
  forest.nameAt = (x, y) => names.find(b => x > b[0] - 3 && x < b[0] + b[2] + 3 && y > b[1] - 5 && y < b[1] + b[3] + 5)?.[4];
  if (snap) { forest.still = { matches: true }; forest.dark = { matches: snap.view.endsWith('dark') }; } forest.instant = !!still;
  forest.work(work);
  window.forest = forest;                                  // 除錯用：在主控台看得到
  hear(localStorage.getItem('forest-sound')); await forest.load(); inset(); render(); forest.home(true); refresh(); if (peeked) peek(peeked); else if (open && wide.matches) forest.fly(open);
  forest.instant = false; if (snap) await handIn(); else data && localStorage.setItem('forest-state', JSON.stringify(data));
} catch (e) { console.error(e); forest = null; if (still) toast('這台裝置畫不出立體森林，先用伺服器畫好的圖。點樹和澆水照常可以用。'); else $('#nothree').hidden = false; $('#nothree').textContent = `立體森林畫不出來。重新整理再試一次；清單和澆水照常可以用。（${e.message}）`; }
