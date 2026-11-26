# 蓝山音乐

插件化、多源聚合的在线音乐站。Next.js App Router + Cloudflare Workers，站点本身不绑定任何音乐平台。

## 架构

架构参考 MusicFree（28.9k★）的插件化设计，在 Web 端原创实现：

```
src/core/
  model.ts              统一数据模型（Song / Album / Artist / Playlist / Rank / MediaSource）
  plugin/
    types.ts            插件协议：search / getMediaSource / getLyric / getTopLists …
    builtin/             内置插件：网易云 / QQ音乐 / 酷狗 / 千千
    registry.ts          插件注册表（启停、能力发现）
    wrapper.ts           方法包装层：缓存、并发去重、重试、音质降级
  service.ts            聚合服务：多源搜索、榜单聚合、跨平台换源
  fetcher.ts            上游请求（白名单 + 超时 + 重试）
  cache.ts              短缓存
```

关键点：

- **插件化**：每个平台是一个实现 `Plugin` 接口的插件，新增平台只需增加一个文件并注册。
- **包装层**：业务不直接调用插件，所有调用经 `PluginWrapper` 做缓存、去重、重试与降级。
- **MediaSource**：`{ url, headers, userAgent, quality }`，自定义请求头解决防盗链。
- **换源**：本平台音源失败时，`service.resolveMedia` 按曲名/歌手/时长跨平台匹配可播替代源。
- **代理**：播放器只请求本站 `/api/proxy`，由服务端带上插件返回的 headers 转发音频流。

## 开发

```bash
npm install
npm run dev        # http://localhost:8081
npm run typecheck
npm run lint
npm test
```

## 部署

Push 到 `main`：CI（typecheck / lint / test）通过后，`deploy-cloudflare` 自动执行 `npm run cf:build` + `wrangler deploy`，发布到 `music.ycxdev.com`。

一次性配置仓库 Secrets：

```bash
gh secret set CLOUDFLARE_API_TOKEN -R devycx/music
gh secret set CLOUDFLARE_ACCOUNT_ID -R devycx/music
```

本地手动部署仅用于预览 / 热修复：

```bash
npm run cf:build
npm run cf:deploy
```

## 线上音源说明

Cloudflare Workers 出口在海外，国内平台会限制；纯 Workers 部署下「搜索 / 榜单 / 歌词」可用，但播放音源不稳定。在国内网络机器上启用可选的中转代理即可恢复完整能力，见 [docs/PROXY-SETUP.md](./docs/PROXY-SETUP.md)。

## 免责声明

见 [DISCLAIMER.md](./DISCLAIMER.md)。仅供学习研究，不用于商业用途。
