import { NextResponse } from 'next/server';
import { resolveMedia } from '@/core/service';
import { isPlatform, isQuality } from '@/core/model';
import { bad, fail, json } from '@/lib/respond';

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const platform = params.get('platform');
  const id = (params.get('id') ?? '').trim();
  const quality = params.get('quality') ?? 'standard';
  if (!isPlatform(platform) || id === '' || !isQuality(quality)) return bad('参数无效');

  const hint = {
    title: params.get('title') ?? undefined,
    artist: params.get('artist') ?? undefined,
    duration: Number(params.get('duration') ?? '0') || undefined,
  };

  try {
    const result = await resolveMedia(platform, id, quality, hint);
    if (result === null) {
      return NextResponse.json({ error: '暂无可用音源（可能需会员或已失效）' }, { status: 410 });
    }
    return json(result, 120);
  } catch (err) {
    return fail(err);
  }
}
