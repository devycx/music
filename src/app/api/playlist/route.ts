import { getPlaylist } from '@/core/service';
import { isPlatform } from '@/core/model';
import { bad, fail, json } from '@/lib/respond';

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const platform = params.get('platform');
  const id = (params.get('id') ?? '').trim();
  const page = Number(params.get('page') ?? '1');
  if (!isPlatform(platform) || id === '') return bad('platform / id 无效');
  if (!Number.isInteger(page) || page < 1 || page > 50) return bad('page 无效');
  try {
    return json(await getPlaylist(platform, id, page), 300);
  } catch (err) {
    return fail(err);
  }
}
