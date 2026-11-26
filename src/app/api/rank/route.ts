import { getRankList } from '@/core/service';
import { isPlatform } from '@/core/model';
import { bad, fail, json } from '@/lib/respond';

export async function GET(request: Request): Promise<Response> {
  const raw = new URL(request.url).searchParams.get('platform');
  if (raw !== null && !isPlatform(raw)) return bad('platform 无效');
  try {
    const ranks = await getRankList(raw ?? undefined);
    return json({ data: ranks }, 600);
  } catch (err) {
    return fail(err);
  }
}
