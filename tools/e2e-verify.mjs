/* 终检：首页/搜索/榜单三页 —— 可播 + 不出现音源名称 */
const port = process.argv[2] || '9225';
const base = process.argv[3] || 'https://music.ycxdev.com';

const ws = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('no target')), 25000);
  const poll = async () => {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) { clearTimeout(timer); resolve(page.webSocketDebuggerUrl); return; }
    } catch { /* 等 chrome */ }
    setTimeout(poll, 300);
  };
  poll();
});
const socket = new WebSocket(ws);
let id = 0;
const pending = new Map();
socket.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((resolve) => {
  id += 1;
  pending.set(id, resolve);
  socket.send(JSON.stringify({ id, method, params }));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await new Promise((r) => { socket.onopen = r; });
await send('Page.enable');
await send('Runtime.enable');
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__audioLog=[];(function(){const O=window.Audio;const P=function(...a){const x=new O(...a);window.__audioLog.push(x);return x};P.prototype=O.prototype;window.Audio=P})();`,
});

const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return res.result?.result?.value;
};
const go = async (path, wait = 6500) => {
  await send('Page.navigate', { url: base + path });
  await sleep(wait);
};

const SOURCE_WORDS = ['QQ音乐', 'QQ音樂', '米兔', 'JioSaavn', 'Jio', '酷狗', '网易云', '千千'];

await go('/');
const home = await evaluate(`(() => {
  const text = document.body.innerText;
  const rows = [...document.querySelectorAll('button')].filter((b) => (b.className || '').includes('min-h-[56px]'));
  overrides = (window.__audioLog || []).length;
  return {
    hotRows: rows.length,
    rankCards: [...document.querySelectorAll('a[href*="/rank/"]')].length,
    rankTitles: [...document.querySelectorAll('a[href*="/rank/"]')].map((a) => (a.innerText || '').split('\\n')[0]).slice(0, 6),
    text,
  };
})()`);
const hit = SOURCE_WORDS.filter((w) => String(home.text).includes(w));
console.log('首页: 热歌行=%d 榜单卡=%d 命中源名=%j', home.hotRows, home.rankCards, hit);
console.log('  榜单标题:', JSON.stringify(home.rankTitles));

// 点第二首验证播放
const box = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('button')].filter((b) => (b.className || '').includes('min-h-[56px]'));
  const r = (rows[1] || rows[0]).getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
})()`);
for (const type of ['mousePressed', 'mouseReleased']) {
  await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await sleep(80);
}
await sleep(15000);
const play = await evaluate(`(() => { const a = (window.__audioLog || [])[0]; return a ? { t: Number(a.currentTime.toFixed(2)), d: a.duration, paused: a.paused, rs: a.readyState, src: String(a.src).slice(0, 50) } : null; })()`);
console.log('首页播放:', JSON.stringify(play));

await go('/search?q=' + encodeURIComponent('晴天'));
const search = await evaluate(`(() => {
  const text = document.body.innerText;
  const chips = [...document.querySelectorAll('button.chip, .chip')].map((c) => (c.innerText || '').trim());
  const rows = [...document.querySelectorAll('button')].filter((b) => (b.className || '').includes('min-h-[56px]'));
  return { chips, rows: rows.length, text };
})()`);
console.log('搜索页: 筛选=%j 结果行=%d 命中源名=%j', search.chips, search.rows, SOURCE_WORDS.filter((w) => String(search.text).includes(w)));

await go('/rank/qqmp3/hot?t=' + encodeURIComponent('热歌榜'));
const rank = await evaluate(`(() => {
  const h1 = document.querySelector('h1');
  const rows = [...document.querySelectorAll('button')].filter((b) => (b.className || '').includes('min-h-[56px]'));
  return { h1: h1 ? h1.innerText : null, rows: rows.length, text: document.body.innerText };
})()`);
console.log('榜单页: 标题=%j 行数=%d 命中源名=%j', rank.h1, rank.rows, SOURCE_WORDS.filter((w) => String(rank.text).includes(w)));

const shot = await send('Page.captureScreenshot', { format: 'png' });
if (shot.result?.data) {
  const fs = await import('node:fs');
  fs.writeFileSync('C:/Users/ycx/Documents/OpenCodeProject/music/.tmp/e2e-rank.png', Buffer.from(shot.result.data, 'base64'));
}
socket.close();
process.exit(0);
