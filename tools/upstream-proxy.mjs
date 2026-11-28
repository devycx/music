/**
 * 国内网络中转代理（零依赖 Node 20+）。
 *
 * 用途：Cloudflare Workers 的出口 IP 在海外，国内音乐平台会拒绝或限流。
 * 在国内网络环境运行本代理，再把它通过 cloudflared / frp 暴露给 Worker，
 * 配置 UPSTREAM_PROXY 后即可恢复四源搜索与播放。
 *
 * 启动：node tools/upstream-proxy.mjs 8803
 * 健康检查：GET /health
 */
import { createServer } from 'node:http';
import { Readable } from 'node:stream';

const PORT = Number(process.argv[2] ?? 8803);

// 与 src/core/fetcher.ts 白名单保持一致，另加音源 CDN
const ALLOWED_HOSTS = new Set([
  'music.163.com', 'm801.music.126.net', 'm701.music.126.net', 'm704.music.126.net',
  'c.y.qq.com', 'u.y.qq.com', 'u6.y.qq.com', 'y.qq.com', 'dl.stream.qqmusic.qq.com',
  'isure.stream.qqmusic.qq.com', 'aqqmusic.tc.qq.com', 'y.gtimg.cn',
  'songsearch.kugou.com', 'm.kugou.com', 'mobilecdn.kugou.com', 'krcs.kugou.com',
  'lyrics.kugou.com', 'api-qianqian.taihe.com', 'audio04.dmhmusic.com',
  'saavnx.vercel.app', 'aac.saavncdn.com', 'c.saavncdn.com',
  'www.qqmp3.vip', 'bb.qqmp3.vip', 'car-bj.kuwo.cn', 'car-er.kuwo.cn',
]);

createServer(async (req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }

  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    const target = new URL(payload.url);
    if (!['http:', 'https:'].includes(target.protocol) || !ALLOWED_HOSTS.has(target.hostname)) {
      res.writeHead(403, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'host not allowed: ' + target.hostname }));
      return;
    }

    const upstream = await fetch(target.toString(), {
      method: payload.method ?? 'GET',
      headers: payload.headers ?? {},
      body: payload.body,
      signal: AbortSignal.timeout(payload.timeoutMs ?? 15000),
    });

    const headers = { 'content-type': upstream.headers.get('content-type') ?? 'application/octet-stream' };
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) headers['content-range'] = contentRange;
    headers['accept-ranges'] = 'bytes';
    res.writeHead(upstream.status, headers);
    if (upstream.body) Readable.fromWeb(upstream.body).pipe(res);
    else res.end();
  } catch (error) {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`upstream-proxy listening on http://127.0.0.1:${PORT}`);
});
