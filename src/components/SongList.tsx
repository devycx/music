'use client';

import { formatDuration } from '@/lib/api';
import { PLATFORM_LABELS, type Song } from '@/core/model';
import { usePlayer } from './PlayerProvider';

export default function SongList({ songs }: { songs: Song[] }) {
  const { play, current } = usePlayer();

  if (songs.length === 0) return <div className="py-12 text-center text-sm text-faint">暂无歌曲</div>;

  return (
    <div className="overflow-hidden rounded-xl border border-line/70 bg-card">
      <div className="grid grid-cols-[2rem_1fr_4rem] gap-3 border-b border-line/60 px-4 py-2 text-xs text-faint sm:grid-cols-[2.5rem_1fr_9rem_8rem_4rem]">
        <span>#</span><span>歌曲</span><span className="hidden sm:block">歌手</span><span className="hidden sm:block">专辑</span><span className="text-right">时长</span>
      </div>
      {songs.map((song, index) => {
        const active = current !== null && current.platform === song.platform && current.id === song.id;
        return (
          <button
            key={`${song.platform}:${song.id}:${index}`}
            onClick={() => play(song, songs)}
            className={`grid w-full grid-cols-[2rem_1fr_4rem] items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-hover sm:grid-cols-[2.5rem_1fr_9rem_8rem_4rem] ${active ? 'bg-accent/10' : ''}`}
          >
            <span className={`text-xs tabular-nums ${active ? 'text-accent' : 'text-faint'}`}>{String(index + 1).padStart(2, '0')}</span>
            <span className="flex min-w-0 items-center gap-3">
              {song.artwork ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={song.artwork} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-hover text-faint">♪</span>
              )}
              <span className="min-w-0">
                <span className={`block truncate text-sm ${active ? 'text-accent' : 'text-content'}`} title={song.title}>{song.title}</span>
                <span className="block truncate text-xs text-faint sm:hidden">{song.artist || '未知歌手'}</span>
                {song.vip === true && <span className="mr-1 rounded bg-warning/15 px-1 text-[10px] text-warning">VIP</span>}
                <span className="text-[10px] text-faint">{PLATFORM_LABELS[song.platform]}</span>
              </span>
            </span>
            <span className="hidden truncate text-xs text-muted sm:block" title={song.artist}>{song.artist || '未知歌手'}</span>
            <span className="hidden truncate text-xs text-faint sm:block" title={song.album}>{song.album ?? '—'}</span>
            <span className="text-right text-xs tabular-nums text-faint">{formatDuration(song.duration)}</span>
          </button>
        );
      })}
    </div>
  );
}
