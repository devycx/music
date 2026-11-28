/**
 * 上游请求层（Workers 兼容）：域名白名单、超时、重试、JSONP 剥壳。
 * 插件只通过这里访问外部，避免散落的裸 fetch。
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const HOSTS = new Set([
  'c.y.qq.com',
  'u.y.qq.com',
  'y.qq.com',
  'y.gtimg.cn',
  'saavnx.vercel.app',
  'www.qqmp3.vip',
  'bb.qqmp3.vip',
]);

/**
 * 允许走明文 http 的域名。
 * qqmp3.vip 用的是私有 CA 证书链（YR2 → Root YR），Cloudflare 不信任，
 * https 出站一律 525；其 80 端口可直连且不做跳转，因此只在白名单内退化为 http。
 */
const HTTP_HOSTS = new Set(['www.qqmp3.vip', 'bb.qqmp3.vip']);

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
  if (target.protocol === 'http:' && !HTTP_HOSTS.has(target.hostname)) throw new FetchError('protocol not allowed');
  if (target.protocol !== 'http:' && target.protocol !== 'https:') throw new FetchError('protocol not allowed');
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
  // 可选：经国内网络中转（Workers 海外出口会被国内平台拒绝）；中转失败自动回退直连
  const proxy = process.env.UPSTREAM_PROXY;
  const useProxy = proxy !== undefined && proxy !== '';

  const request = async (viaProxy: boolean): Promise<Response> =>
    viaProxy
      ? fetch(proxy!, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: target.toString(), method, headers, body: opts.body, timeoutMs }),
          signal: AbortSignal.timeout(timeoutMs + 5000),
        })
      : fetch(target.toString(), {
          method,
          headers,
          body: opts.body,
          signal: AbortSignal.timeout(timeoutMs),
          redirect: 'follow',
        });

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    for (const viaProxy of useProxy ? [true, false] : [false]) {
      try {
        const response = await request(viaProxy);
        if (response.ok) return await response.text();
        lastError = new FetchError('upstream status ' + response.status, response.status);
        if (response.status >= 500 || response.status === 429) continue;
      } catch (err) {
        lastError = err instanceof FetchError ? err : new FetchError(err instanceof Error ? err.message : String(err));
      }
    }
    if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
  }
  throw lastError;
}

export async function fetchJson<T = unknown>(url: string, opts: FetchOptions = {}): Promise<T> {
  return parseJsonText(await fetchText(url, opts)) as T;
}

/**
 * 探测远端音频的真实字节数（用于识别「试听片段」）。
 * 酷我对无版权/无高质的曲目会返回固定的 76 KB 片段，时长只有几秒。
 * 先试 HEAD 读 Content-Length；拿不到再退化为 Range + Content-Range。
 * 都拿不到时返回 0，调用方应视为「无法判断」而不是「不可用」。
 */
export async function probeAudioBytes(url: string): Promise<number> {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return 0;
  }
  if (!/(^|\.)kuwo\.cn$/.test(target.hostname)) return 0;

  const accept = (value: number): number => (value > 1024 ? value : 0);

  try {
    const head = await fetch(target.toString(), {
      method: 'HEAD',
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(1200),
    });
    const length = accept(Number(head.headers.get('content-length') ?? 0));
    if (length > 0) return length;
  } catch {
    /* 退化为 Range */
  }

  try {
    const response = await fetch(target.toString(), {
      headers: { 'User-Agent': UA, Range: 'bytes=0-1' },
      signal: AbortSignal.timeout(1200),
    });
    const range = response.headers.get('content-range');
    const fromRange = Number(/\/(\d+)\s*$/.exec(range ?? '')?.[1] ?? 0);
    const fromLength = Number(response.headers.get('content-length') ?? 0);
    const total = accept(fromRange > 0 ? fromRange : fromLength);
    try {
      await response.body?.cancel();
    } catch {
      /* 流已结束 */
    }
    return total;
  } catch {
    return 0;
  }
}

