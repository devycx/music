import { getRankDetail } from '@/core/service';
import { isPlatform } from '@/core/model';
import { bad, fail, json } from '@/lib/respond';

export async function GET(request: Request, context: { params: Promise<{ platform: string; id: string }> }): Promise<Response> {
  const { platform, id } = await context.params;
  if (!isPlatform(platform)) return bad('platform 无效');
  const page = Number(new URL(request.url).searchParams.get('page') ?? '1');
  if (!Number.isInteger(page) || page < 1 || page > 50) return bad('page 无效');
  try {
    return json(await getRankDetail(platform, id, page), 300);
  } catch (err) {
    return fail(err);
  }
}
