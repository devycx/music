// 内置插件装载点：站点默认携带这四个源，后续可扩展为远程插件。
import { registerPlugin } from '../registry';
import baidu from './baidu';
import kugou from './kugou';
import netease from './netease';
import qqmp3 from './qqmp3';
import saavn from './saavn';
import tencent from './tencent';

let loaded = false;

export function loadBuiltinPlugins(): void {
  if (loaded) return;
  loaded = true;
  registerPlugin(netease);
  registerPlugin(tencent);
  registerPlugin(kugou);
  registerPlugin(baidu);
  registerPlugin(saavn);
  registerPlugin(qqmp3);
}

loadBuiltinPlugins();
