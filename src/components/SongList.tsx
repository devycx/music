'use client';

import { useEffect, useState } from 'react';
import { formatDuration } from '@/lib/api';
import type { Song } from '@/core/model';
import { usePlayer } from './PlayerProvider';

/** 上游没给封面或图片加载失败时，用标题首字生成一张确定性封面，避免空位/破图 */
function fallbackCover(title: string): string {
  const palettes = [
    ['#1ed760', '#0a6e38'],
    ['#5eead4', '#0f766e'],
    ['#74b0ff', '#5b5bd6'],
    ['#ffd166', '#e76f51'],
  ];
  const hash = Array.from(title).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const [from, to] = palettes[hash % palettes.length];
  const initial = (Array.from(title)[0] ?? '音').replace(/[&<>"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="80" height="80" fill="url(#g)"/><text x="40" y="56" text-anchor="middle" font-size="44" font-family="sans-serif" fill="#fff">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function SongArtwork({ song }: { song: Song }) {
  const [broken, setBroken] = useState(false);
  const src = song.artwork !== undefined && song.artwork !== '' && !broken
    ? song.artwork
    : fallbackCover(song.title);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className="h-10 w-10 shrink-0 rounded-md object-cover"
      loading="lazy"
      onError={() => setBroken(true)}
    />
  );
}

export default function SongList({ songs }: { songs: Song[] }) {
  const { play, prefetch, current } = usePlayer();

  // 首页曲目对所有访客相同：进来就预热直链与封面，命中边缘缓存后后续访客几乎零等待
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const warm = songs.slice(0, 12);
      for (const song of warm) {
        const image = new Image();
        image.src = song.artwork ?? fallbackCover(song.title);
      }
      for (const song of warm.slice(0, 8)) prefetch(song);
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
              <SongArtwork song={song} />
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
