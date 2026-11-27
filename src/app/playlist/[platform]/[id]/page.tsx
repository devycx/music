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
    <div className="space-y-8">
      <div className="flex items-center gap-2 text-meta text-faint">
        <Link href="/" className="transition-colors duration-150 hover:text-accent">首页</Link><span aria-hidden="true">/</span><span>歌单</span>
      </div>
      {playlist !== undefined && (
        <div className="flex items-center gap-5 border-b border-line/60 pb-8">
          {playlist.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={playlist.cover} alt="" className="h-24 w-24 shrink-0 rounded-lg object-cover" />
          ) : (
            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg bg-hover text-faint">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <circle cx="7.5" cy="17" r="2.4" fill="currentColor" stroke="none" />
                <circle cx="16.5" cy="15" r="2.4" fill="currentColor" stroke="none" />
                <path d="M9.9 17V5.8l9-1.8V15" />
              </svg>
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-title">{playlist.title}</h1>
            <div className="mt-2 text-meta text-muted">
              {playlist.creator ? `${playlist.creator} · ` : ''}
              <span className="tabular-nums">{playlist.count ?? 0}</span> 首 · {isPlatform(platform) ? PLATFORM_LABELS[platform] : platform}
            </div>
          </div>
        </div>
      )}
      {error !== null && <div className="card text-body text-danger">{error}</div>}
      {loading && <div className="skeleton h-72 rounded-lg" />}
      {!loading && error === null && data !== null && (
        <>
          <SongList songs={data.music.data} />
          <div className="flex items-center justify-center gap-4">
            <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="btn disabled:cursor-not-allowed disabled:opacity-40">上一页</button>
            <span className="text-meta tabular-nums text-faint">第 {page} 页{data.music.isEnd ? '，已到底' : ''}</span>
            <button disabled={data.music.isEnd} onClick={() => setPage((value) => value + 1)} className="btn disabled:cursor-not-allowed disabled:opacity-40">下一页</button>
          </div>
        </>
      )}
    </div>
  );
}
