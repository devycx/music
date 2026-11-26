'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { PLATFORM_LABELS, isPlatform, type Paged, type Song } from '@/core/model';
import SongList from '@/components/SongList';

export default function RankDetailPage() {
  const params = useParams<{ platform: string; id: string }>();
  const platform = params.platform;
  const id = params.id;
  const [data, setData] = useState<Paged<Song> | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isPlatform(platform)) {
      setError('平台无效');
      setLoading(false);
      return;
    }
    let disposed = false;
    setLoading(true);
    setError(null);
    void apiGet<Paged<Song>>(`/api/rank/${platform}/${encodeURIComponent(id)}?page=${page}`)
      .then((result) => { if (!disposed) setData(result); })
      .catch((err: unknown) => { if (!disposed) setError(err instanceof Error ? err.message : '加载失败'); })
      .finally(() => { if (!disposed) setLoading(false); });
    return () => { disposed = true; };
  }, [platform, id, page]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-faint">
        <Link href="/#ranks" className="hover:text-accent">榜单</Link><span>/</span>
        <span>{isPlatform(platform) ? PLATFORM_LABELS[platform] : platform}</span>
      </div>
      <h1 className="text-2xl font-semibold">榜单详情</h1>
      {error !== null && <div className="card text-sm text-danger">{error}</div>}
      {loading && <div className="h-64 animate-pulse rounded-xl bg-card" />}
      {!loading && error === null && data !== null && (
        <>
          <SongList songs={data.data} />
          <div className="flex items-center justify-center gap-3">
            <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="btn disabled:opacity-40">上一页</button>
            <span className="text-xs text-faint">第 {page} 页{data.isEnd ? ' · 已到底' : ''}</span>
            <button disabled={data.isEnd} onClick={() => setPage((value) => value + 1)} className="btn disabled:opacity-40">下一页</button>
          </div>
        </>
      )}
    </div>
  );
}
