# 国内音源代理（可选）

## 为什么需要

Cloudflare Workers 的出口 IP 在海外。网易云、酷狗、千千的公开接口会拒绝或限流海外 IP；QQ音乐的匿名播放票据接口（`104003` / `500001`）也已基本不可用。因此**纯 Workers 部署下，搜索/榜单可用，但播放音源不稳定**。

在本地（国内网络）开发时，四源搜索与网易云/酷狗/千千播放均可用。要让线上也恢复完整能力，需要一台国内网络的机器做中转。

## 启用步骤

### 1. 国内机器启动代理

```bash
node tools/upstream-proxy.mjs 8803
# 验证：curl http://127.0.0.1:8803/health  → ok
```

代理只转发白名单内的音乐平台与音频 CDN，避免被当作开放代理滥用。

### 2. 暴露到公网

任选一种：

- **临时**（快速验证）：`cloudflared tunnel --url http://127.0.0.1:8803`，会输出 `https://xxx.trycloudflare.com`
- **固定**：在已有 cloudflared 隧道配置中增加一条 ingress，把某个子域（如 `music-api.ycxdev.com`）指向 `http://127.0.0.1:8803`

> 已有的 `oc` 隧道正在服务 OpenCode，修改其配置会影响现有服务，请新建隧道或单独配置后再重启。

### 3. 配置 Worker Secret

```bash
wrangler secret put UPSTREAM_PROXY
# 输入上一步得到的 URL，例如 https://music-api.ycxdev.com
```

### 4. 重新部署

```bash
npm run cf:build && wrangler deploy
```

### 5. 验证

```bash
curl https://music.ycxdev.com/api/search?q=晴天
# 四源都应有结果，failed 为空
```

## 安全建议

- 代理只监听 `127.0.0.1`，由 cloudflared 负责公网入口。
- 建议在 cloudflared 前置 Cloudflare Access 或给代理加一个 `X-Proxy-Token` 校验，防止被他人滥用。
- 音频流会经过代理，注意机器带宽与流量成本。
