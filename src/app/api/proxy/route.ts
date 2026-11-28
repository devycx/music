/**
 * 音频流代理：用插件返回的 headers（Referer / Cookie / UA）转发上游音源。
 * 播放器只请求本站 /api/proxy，避开防盗链与混合内容限制。
 */
import { resolveMedia } from '@/core/service';
import { isPlatform, isQuality } from '@/core/model';
import { bad, fail } from '@/lib/respond';

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const platform = params.get('platform');
  const id = (params.get('id') ?? '').trim();
  const quality = params.get('quality') ?? 'standard';
  if (!isPlatform(platform) || id === '' || !isQuality(quality)) return bad('参数无效');

  try {
    const resolved = await resolveMedia(platform, id, quality, {
      title: params.get('title') ?? undefined,
      artist: params.get('artist') ?? undefined,
      duration: Number(params.get('duration') ?? '0') || undefined,
    });
    if (resolved === null) return new Response('no available source', { status: 410 });

    const source = resolved.source;
    // 上游偶有返回 http 直链；默认升级到 https。酷我 CDN 的 TLS 在 Workers 出口会 525，
    // 插件已将它标记为 http，这里保留明文（浏览器侧仍通过本站 https 代理取流）。
    const host = new URL(source.url).hostname;
    const upstreamUrl = host.endsWith('.kuwo.cn') ? source.url : source.url.replace(/^http:\/\//, 'https://');
    const audioHeaders: Record<string, string> = {
      'User-Agent': source.userAgent ?? 'Mozilla/5.0',
      ...(source.headers ?? {}),
      ...(request.headers.get('range') ? { Range: request.headers.get('range')! } : {}),
    };
    const proxy = process.env.UPSTREAM_PROXY;
    let upstream: Response | null = null;
    if (proxy !== undefined && proxy !== '') {
      try {
        const viaProxy = await fetch(proxy, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: upstreamUrl, method: 'GET', headers: audioHeaders, timeoutMs: 30000 }),
        });
        if (viaProxy.ok || viaProxy.status === 206) upstream = viaProxy;
      } catch {
        // 中转不可用时回退直连
      }
    }
    if (upstream === null) upstream = await fetch(upstreamUrl, { headers: audioHeaders });
    if (!upstream.ok && upstream.status !== 206) {
      return new Response('upstream audio error: ' + upstream.status, { status: 502 });
    }

    const headers = new Headers();
    headers.set('Content-Type', upstream.headers.get('content-type') ?? 'audio/mpeg');
    const range = upstream.headers.get('content-range');
    if (range !== null) headers.set('Content-Range', range);
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Cache-Control', 'private, max-age=300');
    headers.set('X-Audio-Source', resolved.from);
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (err) {
    return fail(err);
  }
}
