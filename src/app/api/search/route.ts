import { search } from '@/core/service';
import { isMediaType, isPlatform } from '@/core/model';
import { bad, fail, json } from '@/lib/respond';

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const query = (params.get('q') ?? '').trim();
  const type = params.get('type') ?? 'music';
  const page = Number(params.get('page') ?? '1');
  const rawPlatform = params.get('platform');

  if (query === '' || query.length > 80) return bad('q 需在 1–80 字符之间');
  if (!isMediaType(type)) return bad('type 无效');
  if (!Number.isInteger(page) || page < 1 || page > 50) return bad('page 需在 1–50 之间');
  if (rawPlatform !== null && rawPlatform !== 'all' && !isPlatform(rawPlatform)) return bad('platform 无效');

  try {
    const platform = rawPlatform === null || rawPlatform === 'all' ? undefined : rawPlatform;
    return json(await search(query, type, page, platform), 30);
  } catch (err) {
    return fail(err);
  }
}
