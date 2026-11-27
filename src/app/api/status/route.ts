import { pluginMeta } from '@/core/service';
import { json } from '@/lib/respond';

export async function GET(): Promise<Response> {
  return json(
    {
      name: '风听音乐',
      version: process.env.APP_VERSION ?? '0.0.0',
      plugins: pluginMeta(),
      disclaimer: '仅供学习研究；音源来自第三方公开接口，本站不存储、不分发音频。',
    },
    3600
  );
}
