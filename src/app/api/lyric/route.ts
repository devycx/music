import { getLyric } from '@/core/service';
import { isPlatform } from '@/core/model';
import { bad, fail } from '@/lib/respond';

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const platform = params.get('platform');
  const id = (params.get('id') ?? '').trim();
  if (!isPlatform(platform) || id === '') return bad('参数无效');

  try {
    const lyric = await getLyric(platform, id, {
      title: params.get('title') ?? undefined,
      artist: params.get('artist') ?? undefined,
    });
    if (lyric === null) return new Response('', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    return new Response(lyric.rawLrc, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=600',
        ...(lyric.translation ? { 'X-Lyric-Translation': encodeURIComponent(lyric.translation) } : {}),
      },
    });
  } catch (err) {
    return fail(err);
  }
}
