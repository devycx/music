import { pluginMeta } from '@/core/service';
import { json } from '@/lib/respond';

export async function GET(): Promise<Response> {
  return json(pluginMeta(), 3600);
}
