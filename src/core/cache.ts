/**
 * 进程内短缓存。Workers isolate 生命周期内有效，跨请求复用；
 * TTL 到期自动失效，不持久化（音源链接本身会过期，不宜长缓存）。
 */
interface Entry<T> {
  value: T;
  expire: number;
}

const store = new Map<string, Entry<unknown>>();

export async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  const now = Date.now();
  if (hit !== undefined && hit.expire > now) return hit.value as T;
  const value = await loader();
  store.set(key, { value, expire: now + ttlMs });
  return value;
}

export function clearCache(prefix?: string): void {
  if (prefix === undefined) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

/** 并发去重：同一 key 的并发请求共用一次加载 */
const inflight = new Map<string, Promise<unknown>>();

export async function dedupe<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const running = inflight.get(key);
  if (running !== undefined) return running as Promise<T>;
  const task = loader().finally(() => inflight.delete(key));
  inflight.set(key, task);
  return task;
}
