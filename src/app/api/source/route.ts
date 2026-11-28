/**
 * 播放源解析：只返回「直链 + 必要请求头」，不转发音频字节。
 *
 * 前端拿到响应后自行决定播放方式：
 *   - headers 为空   → <audio src=直链>，浏览器直连上游 CDN（不经 Worker，零流量成本）
 *   - headers 非空   → 回退到 /api/proxy 由服务端补请求头转发
 *
 * 之所以这样拆：Cloudflare 出口常被上游 CDN 拒绝，而客户端出口不会；直连同时
 * 避开 Worker 内存与计费。解析本身仍需服务端完成（上游要 Referer / 签名）。
 */
import { resolveMedia } from '@/core/service';
import { isPlatform, isQuality } from '@/core/model';
import { bad, fail, json } from '@/lib/respond';

/**
 * 允许 <audio> 免请求头直连的 CDN。
 * 酷我与 saavn CDN 实测均不校验 Referer 且支持 Range（206），
 * 命中时忽略插件给的 headers 直接直连，省掉 Worker 转发。
 */
const DIRECT_HOSTS = /(^|\.)(kuwo\.cn|saavncdn\.com)$/;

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
    const url = source.url.replace(/^http:\/\//, 'https://');
    const headers = Object.fromEntries(
      Object.entries(source.headers ?? {}).filter(([, value]) => typeof value === 'string' && value !== '')
    );
    let direct = Object.keys(headers).length === 0;
    try {
      direct = direct || DIRECT_HOSTS.test(new URL(url).hostname);
    } catch {
      /* url 非法时交给播放器走代理报错 */
    }

    return json(
      {
        url,
        headers: direct ? {} : headers,
        quality: source.quality,
        bitrate: source.bitrate ?? null,
        direct,
      },
      0
    );
  } catch (err) {
    return fail(err);
  }
}
