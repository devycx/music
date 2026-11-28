// 内置插件装载点。
// 只注册「Workers 出口实测能拿到音频」的源；netease / kugou / baidu 因上游拒绝
// Cloudflare 出口已下线（源码见 git 历史）。
import { registerPlugin } from '../registry';
import qqmp3 from './qqmp3';
import saavn from './saavn';
import tencent from './tencent';

let loaded = false;

export function loadBuiltinPlugins(): void {
  if (loaded) return;
  loaded = true;
  // 顺序即跨源兜底的尝试顺序：qqmp3 为主源，saavn 是最稳的换源目标，
  // tencent 在 Workers 出口拿不到 vkey 只提供搜索/榜单，放最后。
  registerPlugin(qqmp3);
  registerPlugin(saavn);
  registerPlugin(tencent);
}

loadBuiltinPlugins();
