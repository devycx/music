/**
 * 播放源解析：只返回上游音频直链，音频字节由浏览器 <audio> 直连 CDN。
 * 站点不转发音频流：省掉 Worker 流量 / 延迟，也避开 Cloudflare 出口被上游拒绝。
 */
import { resolveMedia } from '@/core/service';
import { isPlatform, isQuality } from '@/core/model';
import { bad, fail, json } from '@/lib/respond';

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
    if (resolved === null) return json({ error: 'no-source' }, 0);

    const { source } = resolved;
    // Workers 侧强制 https；部分上游会给 http 直链
    const url = source.url.replace(/^http:\/\//, 'https:');
    // 首页曲目对所有访问者相同，短边缘缓存让后续访客直接命中，省掉重复解析
    return json({ url, quality: source.quality, bitrate: source.bitrate ?? null }, 60);
  } catch (err) {
    return fail(err);
  }
}
