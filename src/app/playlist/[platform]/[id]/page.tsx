'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { PLATFORM_LABELS, isPlatform, type Paged, type Playlist, type Song } from '@/core/model';
import SongList from '@/components/SongList';

interface PlaylistResponse {
  playlist?: Playlist;
  music: Paged<Song>;
}

export default function PlaylistPage() {
  const params = useParams<{ platform: string; id: string }>();
  const platform = params.platform;
  const id = params.id;
  const [data, setData] = useState<PlaylistResponse | null>(null);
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
    const query = new URLSearchParams({ platform, id, page: String(page) });
    void apiGet<PlaylistResponse>(`/api/playlist?${query.toString()}`)
      .then((result) => { if (!disposed) setData(result); })
      .catch((err: unknown) => { if (!disposed) setError(err instanceof Error ? err.message : '加载失败'); })
      .finally(() => { if (!disposed) setLoading(false); });
    return () => { disposed = true; };
  }, [platform, id, page]);

  const playlist = data?.playlist;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-faint">
        <Link href="/" className="hover:text-accent">首页</Link><span>/</span><span>歌单</span>
      </div>
      {playlist !== undefined && (
        <div className="card flex items-center gap-4">
          {playlist.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={playlist.cover} alt="" className="h-24 w-24 rounded-xl object-cover" />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-hover text-3xl text-faint">♪</div>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">{playlist.title}</h1>
            <div className="mt-2 text-xs text-muted">
              {playlist.creator ? `${playlist.creator} · ` : ''}
              {playlist.count ?? 0} 首 · {isPlatform(platform) ? PLATFORM_LABELS[platform] : platform}
            </div>
          </div>
        </div>
      )}
      {error !== null && <div className="card text-sm text-danger">{error}</div>}
      {loading && <div className="h-64 animate-pulse rounded-xl bg-card" />}
      {!loading && error === null && data !== null && (
        <>
          <SongList songs={data.music.data} />
          <div className="flex items-center justify-center gap-3">
            <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="btn disabled:opacity-40">上一页</button>
            <span className="text-xs text-faint">第 {page} 页{data.music.isEnd ? ' · 已到底' : ''}</span>
            <button disabled={data.music.isEnd} onClick={() => setPage((value) => value + 1)} className="btn disabled:opacity-40">下一页</button>
          </div>
        </>
      )}
    </div>
  );
}
