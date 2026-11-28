'use client';

import { useEffect } from 'react';
import { formatDuration } from '@/lib/api';
import type { Song } from '@/core/model';
import { usePlayer } from './PlayerProvider';

export default function SongList({ songs }: { songs: Song[] }) {
  const { play, prefetch, current } = usePlayer();

  // 首屏几首歌提前解析直链：移动端没有 hover，点击前缓存命中即可直接开播
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const song of songs.slice(0, 5)) prefetch(song);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [songs, prefetch]);

  if (songs.length === 0) return <div className="py-12 text-center text-body text-faint">暂无歌曲</div>;

  // 上游拿不到时长时整列都是「—」，不如不占位置；只要有一首有时长就保留该列
  const hasDuration = songs.some((song) => song.duration > 0);
  const gridCols = hasDuration
    ? 'grid-cols-[2rem_1fr_4rem] sm:grid-cols-[2.5rem_1fr_9rem_8rem_4rem]'
    : 'grid-cols-[2rem_1fr] sm:grid-cols-[2.5rem_1fr_9rem_8rem]';

  return (
    <div className="overflow-hidden rounded-[10px] border border-line/50 bg-card shadow-card">
      <div className={`grid ${gridCols} gap-3 border-b border-line/50 px-4 py-2.5 text-meta text-faint`}>
        <span>#</span><span>歌曲</span><span className="hidden sm:block">歌手</span><span className="hidden sm:block">专辑</span>{hasDuration && <span className="text-right">时长</span>}
      </div>
      {songs.map((song, index) => {
        const active = current !== null && current.platform === song.platform && current.id === song.id;
        return (
          <button
            key={`${song.platform}:${song.id}:${index}`}
            onClick={() => play(song, songs)}
            onPointerEnter={() => prefetch(song)}
            onFocus={() => prefetch(song)}
            onTouchStart={() => prefetch(song)}
            className={`grid min-h-[56px] w-full ${gridCols} items-center gap-3 border-b border-line/40 px-4 py-2 text-left transition-colors duration-150 last:border-b-0 hover:bg-hover ${active ? 'bg-accent/[0.07]' : ''}`}
          >
            <span className={`text-meta tabular-nums ${active ? 'text-accent-ink' : 'text-faint'}`}>{String(index + 1).padStart(2, '0')}</span>
            <span className="flex min-w-0 items-center gap-3">
              {song.artwork ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={song.artwork} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" loading="lazy" />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-hover text-faint">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <circle cx="7.5" cy="17" r="2.4" fill="currentColor" stroke="none" />
                    <circle cx="16.5" cy="15" r="2.4" fill="currentColor" stroke="none" />
                    <path d="M9.9 17V5.8l9-1.8V15" />
                  </svg>
                </span>
              )}
              <span className="min-w-0">
                <span className={`block truncate text-[15px] font-medium ${active ? 'text-accent-ink' : 'text-content'}`} title={song.title}>{song.title}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-meta text-faint">
                  <span className="truncate sm:hidden">{song.artist || '未知歌手'}</span>
                  {song.album !== undefined && <span className="hidden truncate sm:inline">{song.album}</span>}
                </span>
              </span>
            </span>
            <span className="hidden truncate text-meta text-muted sm:block" title={song.artist}>{song.artist || '未知歌手'}</span>
            <span className="hidden truncate text-meta text-faint sm:block" title={song.album}>{song.album ?? '—'}</span>
            {hasDuration && <span className="text-right text-meta tabular-nums text-faint">{song.duration > 0 ? formatDuration(song.duration) : '—'}</span>}
          </button>
        );
      })}
    </div>
  );
}
