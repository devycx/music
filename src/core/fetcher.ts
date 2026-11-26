/**
 * 上游请求层（Workers 兼容）：域名白名单、超时、重试、JSONP 剥壳。
 * 插件只通过这里访问外部，避免散落的裸 fetch。
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const HOSTS = new Set([
  'music.163.com',
  'c.y.qq.com',
  'u.y.qq.com',
  'y.qq.com',
  'api-qianqian.taihe.com',
  'songsearch.kugou.com',
  'm.kugou.com',
  'mobilecdn.kugou.com',
  'krcs.kugou.com',
  'lyrics.kugou.com',
  'y.gtimg.cn',
]);

export class FetchError extends Error {
  constructor(
    message: string,
    readonly status = 0
  ) {
    super(message);
    this.name = 'FetchError';
  }
}

export interface FetchOptions {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  retries?: number;
}

function assertTarget(target: URL): void {
  if (target.protocol !== 'https:') throw new FetchError('protocol not allowed');
  if (!HOSTS.has(target.hostname)) throw new FetchError('host not allowed: ' + target.hostname);
}

export function parseJsonText(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed === '') throw new FetchError('empty upstream body');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('(');
    const end = trimmed.lastIndexOf(')');
    if (start > 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start + 1, end));
      } catch {
        throw new FetchError('jsonp parse failed');
      }
    }
    throw new FetchError('json parse failed');
  }
}

export async function fetchText(url: string, opts: FetchOptions = {}): Promise<string> {
  const target = new URL(url);
  assertTarget(target);
  const timeoutMs = opts.timeoutMs ?? 6000;
  const retries = opts.retries ?? 2;
  let lastError = new FetchError('upstream failed');

  const method = opts.method ?? 'GET';
  const headers = { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', ...(opts.headers ?? {}) };
  // 可选：经国内网络中转（Workers 海外出口会被国内平台拒绝）
  const proxy = process.env.UPSTREAM_PROXY;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = proxy !== undefined && proxy !== ''
        ? await fetch(proxy, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: target.toString(), method, headers, body: opts.body, timeoutMs }),
            signal: AbortSignal.timeout(timeoutMs + 5000),
          })
        : await fetch(target.toString(), {
            method,
            headers,
            body: opts.body,
            signal: AbortSignal.timeout(timeoutMs),
            redirect: 'follow',
          });
      if (response.ok) return await response.text();
      const error = new FetchError('upstream status ' + response.status, response.status);
      if (response.status < 500 && response.status !== 429) throw error;
      lastError = error;
    } catch (err) {
      if (err instanceof FetchError) {
        lastError = err;
        if (err.status > 0 && err.status < 500) throw err;
      } else {
        lastError = new FetchError(err instanceof Error ? err.message : String(err));
      }
    }
    if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
  }
  throw lastError;
}

export async function fetchJson<T = unknown>(url: string, opts: FetchOptions = {}): Promise<T> {
  return parseJsonText(await fetchText(url, opts)) as T;
}
