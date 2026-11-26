'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { PLATFORM_LABELS, PLATFORMS, type MediaType, type SearchResult, type Song } from '@/core/model';
import SongList from '@/components/SongList';

const TYPES: Array<{ key: MediaType; label: string }> = [
  { key: 'music', label: '单曲' },
  { key: 'album', label: '专辑' },
  { key: 'artist', label: '歌手' },
  { key: 'playlist', label: '歌单' },
];

function SearchInner() {
  const router = useRouter();
  const params = useSearchParams();
  const query = params.get('q') ?? '';
  const [input, setInput] = useState(query);
  const [type, setType] = useState<MediaType>('music');
  const [platform, setPlatform] = useState('all');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { setInput(query); }, [query]);

  useEffect(() => {
    if (query === '') return;
    let disposed = false;
    setLoading(true);
    setError(null);
    const search = new URLSearchParams({ q: query, type, page: '1' });
    if (platform !== 'all') search.set('platform', platform);
    void apiGet<SearchResult>(`/api/search?${search.toString()}`)
      .then((data) => { if (!disposed) setResult(data); })
      .catch((err: unknown) => { if (!disposed) setError(err instanceof Error ? err.message : '搜索失败'); })
      .finally(() => { if (!disposed) setLoading(false); });
    return () => { disposed = true; };
  }, [query, type, platform]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = input.trim();
    if (next !== '') router.push(`/search?q=${encodeURIComponent(next)}`);
  }

  const page = result?.[type];

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="flex gap-2">
        <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="搜索音乐…" className="input" aria-label="搜索关键词" />
        <button type="submit" className="btn btn-primary shrink-0">搜索</button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        {TYPES.map((item) => (
          <button key={item.key} onClick={() => setType(item.key)} className={`chip ${type === item.key ? 'chip-active' : ''}`}>{item.label}</button>
        ))}
        <span className="mx-1 h-4 w-px bg-line" />
        <button onClick={() => setPlatform('all')} className={`chip ${platform === 'all' ? 'chip-active' : ''}`}>全部平台</button>
        {PLATFORMS.map((item) => (
          <button key={item} onClick={() => setPlatform(item)} className={`chip ${platform === item ? 'chip-active' : ''}`}>{PLATFORM_LABELS[item]}</button>
        ))}
      </div>

      {query === '' && <div className="card text-sm text-faint">输入关键词开始搜索</div>}
      {error !== null && <div className="card text-sm text-danger">搜索失败：{error}</div>}
      {loading && <div className="h-64 animate-pulse rounded-xl bg-card" />}

      {!loading && error === null && page !== undefined && (
        <>
          <div className="text-xs text-faint">
            共 {page.total ?? page.data.length} 条结果
            {page.failed !== undefined && page.failed.length > 0 && ` · 部分平台失败：${page.failed.map((p) => PLATFORM_LABELS[p]).join('、')}`}
          </div>
          {type === 'music' ? (
            <SongList songs={page.data as Song[]} />
          ) : page.data.length === 0 ? (
            <div className="card text-sm text-faint">没有找到相关内容</div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {page.data.map((item: any, index: number) => {
                const cover = item.artwork ?? item.cover ?? item.avatar;
                const title = item.title ?? item.name;
                const subtitle = item.artist ?? item.creator ?? '';
                const href = type === 'playlist' ? `/playlist/${item.platform}/${encodeURIComponent(item.id)}` : null;
                const body = (
                  <div className="card flex items-center gap-3 transition-colors hover:border-accent/50">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover} alt="" className="h-14 w-14 rounded-lg object-cover" />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-hover text-faint">♪</div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{title}</div>
                      <div className="mt-1 truncate text-xs text-faint">{subtitle} · {PLATFORM_LABELS[item.platform as keyof typeof PLATFORM_LABELS] ?? item.platform}</div>
                    </div>
                  </div>
                );
                return href !== null ? <Link key={`${item.id}-${index}`} href={href}>{body}</Link> : <div key={`${item.id}-${index}`}>{body}</div>;
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-card" />}>
      <SearchInner />
    </Suspense>
  );
}
