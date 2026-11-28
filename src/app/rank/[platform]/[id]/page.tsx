'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { isPlatform, type Paged, type Song } from '@/core/model';
import SongList from '@/components/SongList';

/** 榜单展示名：优先取列表页带来的 t 参数，其次按 id 兜底 */
const RANK_TITLES: Record<string, string> = { hot: '热歌榜', new: '新歌榜', rand: '随机推荐' };

function RankDetailInner() {
  const params = useParams<{ platform: string; id: string }>();
  const search = useSearchParams();
  const platform = params.platform;
  const id = params.id;
  const title = search.get('t') ?? RANK_TITLES[id] ?? '榜单';
  const [data, setData] = useState<Paged<Song> | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isPlatform(platform)) {
      setError('页面不存在');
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
        <Link href="/#ranks" className="transition-colors duration-150 hover:text-accent-ink">榜单</Link><span aria-hidden="true">/</span>
        <span>{title}</span>
      </div>
      <h1 className="text-headline">{title}</h1>
      {error !== null && <div className="card text-body text-danger">{error}</div>}
      {loading && <div className="skeleton h-72 rounded-lg" />}
      {!loading && error === null && data !== null && (
        <>
          <SongList songs={data.data} />
          {data.isEnd === false && (
            <div className="flex items-center justify-center gap-4">
              <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="btn disabled:cursor-not-allowed disabled:opacity-40">上一页</button>
              <span className="text-meta tabular-nums text-faint">第 {page} 页</span>
              <button onClick={() => setPage((value) => value + 1)} className="btn">下一页</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function RankDetailPage() {
  return (
    <Suspense fallback={<div className="skeleton h-72 rounded-lg" />}>
      <RankDetailInner />
    </Suspense>
  );
}
