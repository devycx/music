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
