# 风听音乐

风听音乐是一个插件化、多源聚合的在线音乐站，站点本身不绑定任何音乐平台。

```mermaid
flowchart LR
  U[浏览器 · Next.js UI] --> API["/api 路由 · Cloudflare Workers"]
  API --> SVC[聚合服务 service.ts]
  SVC --> PW[PluginWrapper<br/>缓存 / 去重 / 重试 / 降级]
  PW --> N[网易云]
  PW --> Q[QQ 音乐]
  PW --> K[酷狗]
  PW --> T[千千]
  PW --> J[JioSaavn · 海外可达]
  PW --> M[米兔音乐 · 海外可达]
  N & Q & K & T & J & M --> UP[上游音乐平台]
  U -->|音频请求 /api/proxy| API
  API -->|带插件 headers 转发| UP
```

## 部署 / CI-CD

仓库 `devycx/music`，Worker `fengting-music`，线上 `music.ycxdev.com`。

```text
push main → ci（typecheck / lint / test）→ deploy-cloudflare 自动 npm run cf:build + npx wrangler deploy
```

部署凭据存放在 GitHub Actions Secrets（Settings → Secrets and variables → Actions），不在仓库内：

- `CLOUDFLARE_API_TOKEN`：Cloudflare API Token（「编辑 Cloudflare Workers」模板，区域 `ycxdev.com`、本账号，无过期）；
- `CLOUDFLARE_ACCOUNT_ID`：`24c59299b11a61eed6fc8902524e0515`。

命令行配置 / 轮换：

```powershell
gh secret set CLOUDFLARE_API_TOKEN -R devycx/music --body '<token>'
gh secret set CLOUDFLARE_ACCOUNT_ID -R devycx/music --body '24c59299b11a61eed6fc8902524e0515'
```

手动触发一次部署：`gh workflow run deploy-cloudflare.yml -R devycx/music`；
查看流水线：`gh run list -R devycx/music --limit 5`。常规发布不要本地 `wrangler deploy`（仅热修复 / 回滚用）。
