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
    <div className="space-y-8">
      <div className="flex items-center gap-2 text-meta text-faint">
        <Link href="/#ranks" className="transition-colors duration-150 hover:text-accent">榜单</Link><span aria-hidden="true">/</span>
        <span>{isPlatform(platform) ? PLATFORM_LABELS[platform] : platform}</span>
      </div>
      <h1 className="text-headline">{isPlatform(platform) ? `${PLATFORM_LABELS[platform]}榜单` : '榜单'}</h1>
      {error !== null && <div className="card text-body text-danger">{error}</div>}
      {loading && <div className="skeleton h-72 rounded-lg" />}
      {!loading && error === null && data !== null && (
        <>
          <SongList songs={data.data} />
          <div className="flex items-center justify-center gap-4">
            <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="btn disabled:cursor-not-allowed disabled:opacity-40">上一页</button>
            <span className="text-meta tabular-nums text-faint">第 {page} 页{data.isEnd ? '，已到底' : ''}</span>
            <button disabled={data.isEnd} onClick={() => setPage((value) => value + 1)} className="btn disabled:cursor-not-allowed disabled:opacity-40">下一页</button>
          </div>
        </>
      )}
    </div>
  );
}
