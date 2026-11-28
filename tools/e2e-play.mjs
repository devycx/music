/* 端到端验收 v2：用真实鼠标事件点击，确保满足浏览器 user activation 要求 */
const port = process.argv[2] || '9223';
const url = process.argv[3] || 'https://music.ycxdev.com/';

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
function send(method, params = {}) {
  return new Promise((resolve) => {
    id += 1;
    pending.set(id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((resolve) => { socket.onopen = resolve; });
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__audioLog = [];
    (function(){
      const Orig = window.Audio;
      const Patched = function(...args){ const a = new Orig(...args); window.__audioLog.push(a); return a; };
      Patched.prototype = Orig.prototype;
      window.Audio = Patched;
    })();
  `,
});

await send('Page.navigate', { url });
await sleep(6000);

const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return res.result?.result?.value;
};

const box = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('button')].filter((b) => (b.className || '').includes('min-h-[56px]'));
  if (!rows.length) return null;
  const r = rows[0].getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), text: (rows[0].innerText || '').replace(/\\s+/g, ' ').slice(0, 40) };
})()`);
console.log('目标行:', JSON.stringify(box));
if (!box) { socket.close(); process.exit(1); }

for (const type of ['mousePressed', 'mouseReleased']) {
  await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await sleep(80);
}

await sleep(10000);

const after = await evaluate(`(() => {
  const a = (window.__audioLog || [])[0];
  const bar = document.body.innerText;
  return {
    src: a ? String(a.src).slice(0, 70) : null,
    currentTime: a ? Number(a.currentTime.toFixed(2)) : null,
    duration: a ? (Number.isFinite(a.duration) ? Number(a.duration.toFixed(1)) : null) : null,
    paused: a ? a.paused : null,
    readyState: a ? a.readyState : null,
    volume: a ? a.volume : null,
    errCode: a && a.error ? a.error.code : null,
    timeLabelShown: (bar.match(/\\d{2}:\\d{2}/g) || []).slice(0, 3),
  };
})()`);
console.log('播放状态:', JSON.stringify(after, null, 1));

const shot = await send('Page.captureScreenshot', { format: 'png' });
if (shot.result?.data) {
  const fs = await import('node:fs');
  fs.writeFileSync('C:/Users/ycx/Documents/OpenCodeProject/music/.tmp/e2e-home.png', Buffer.from(shot.result.data, 'base64'));
  console.log('截图已保存 .tmp/e2e-home.png');
}

socket.close();
process.exit(0);
