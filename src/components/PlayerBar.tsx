'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiText, formatDuration } from '@/lib/api';
import { currentLineIndex, parseLrc, type LyricLine } from '@/lib/lrc';
import { songSubtitle, usePlayer } from './PlayerProvider';

function Icon({ name }: { name: 'prev' | 'play' | 'pause' | 'next' | 'volume' | 'lyric' | 'close' }) {
  const common = { viewBox: '0 0 24 24', className: 'h-5 w-5 fill-current' };
  if (name === 'play') return <svg {...common}><path d="M8 5v14l11-7z" /></svg>;
  if (name === 'pause') return <svg {...common}><path d="M6 5h4v14H6zm8 0h4v14h-4z" /></svg>;
  if (name === 'prev') return <svg {...common}><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" /></svg>;
  if (name === 'next') return <svg {...common}><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z" /></svg>;
  if (name === 'volume') return <svg {...common}><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z" /></svg>;
  if (name === 'close') return <svg {...common}><path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z" /></svg>;
  return <svg {...common}><path d="M4 5h16v2H4zm0 4h11v2H4zm0 4h16v2H4zm0 4h11v2H4z" /></svg>;
}

function LyricPanel() {
  const { current, currentTime } = usePlayer();
  const [lines, setLines] = useState<LyricLine[]>([]);
  const activeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (current === null) {
      setLines([]);
      return;
    }
    let disposed = false;
    const params = new URLSearchParams({ platform: current.platform, id: current.id });
    if (current.title) params.set('title', current.title);
    if (current.artist) params.set('artist', current.artist);
    void apiText(`/api/lyric?${params.toString()}`).then((text) => {
      if (!disposed) setLines(parseLrc(text));
    });
    return () => { disposed = true; };
  }, [current]);

  const active = currentLineIndex(lines, currentTime);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [active]);

  if (lines.length === 0) return <div className="py-10 text-center text-sm text-faint">暂无歌词</div>;

  return (
    <div className="h-[420px] overflow-y-auto px-5 py-4">
      {lines.map((line, index) => (
        <div
          key={`${line.time}-${index}`}
          ref={index === active ? activeRef : undefined}
          className={`py-2 text-center text-sm transition-all ${index === active ? 'font-semibold text-accent' : 'text-faint'}`}
        >
          {line.text}
        </div>
      ))}
    </div>
  );
}

export default function PlayerBar() {
  const { current, playing, loading, error, currentTime, duration, volume, toggle, next, prev, seek, setVolume, close } = usePlayer();
  const [showLyric, setShowLyric] = useState(false);

  const toggleLyric = useCallback(() => setShowLyric((value) => !value), []);

  if (current === null) return null;

  return (
    <>
      {showLyric && (
        <aside className="fixed bottom-24 right-4 z-50 w-[min(90vw,380px)] animate-slide-up overflow-hidden rounded-2xl border border-line bg-surface/95 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-line/70 px-5 py-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{current.title}</div>
              <div className="truncate text-xs text-muted">{songSubtitle(current)}</div>
            </div>
            <button onClick={toggleLyric} aria-label="关闭歌词" className="rounded-lg p-1.5 text-muted hover:bg-hover hover:text-content">
              <Icon name="close" />
            </button>
          </div>
          <LyricPanel />
        </aside>
      )}

      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-line/70 bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex h-20 max-w-6xl items-center gap-3 px-3 sm:gap-4 sm:px-6">
          <button onClick={toggleLyric} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label="查看歌词">
            {current.artwork ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.artwork} alt="" className={`h-12 w-12 shrink-0 rounded-lg object-cover ${playing ? 'ring-1 ring-accent/50' : ''}`} />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-hover text-faint">♪</div>
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-medium" title={current.title}>{current.title}</div>
              <div className="truncate text-xs text-muted">{songSubtitle(current)}</div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            <button onClick={prev} aria-label="上一首" className="hidden rounded-lg p-2 text-muted transition-colors hover:bg-hover hover:text-content sm:block"><Icon name="prev" /></button>
            <button onClick={toggle} aria-label={playing ? '暂停' : '播放'} className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-page transition-colors hover:bg-accent-hover">
              {loading ? <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-page/30 border-t-page" /> : <Icon name={playing ? 'pause' : 'play'} />}
            </button>
            <button onClick={next} aria-label="下一首" className="hidden rounded-lg p-2 text-muted transition-colors hover:bg-hover hover:text-content sm:block"><Icon name="next" /></button>
          </div>

          <div className="hidden flex-1 items-center gap-2 md:flex">
            <span className="w-10 text-right text-xs tabular-nums text-faint">{formatDuration(currentTime)}</span>
            <input
              type="range" min={0} max={duration || 1} step={1} value={Math.min(currentTime, duration || 1)}
              onChange={(event) => seek(Number(event.target.value))} aria-label="播放进度"
              className="h-1 w-full cursor-pointer appearance-none rounded-full bg-line"
            />
            <span className="w-10 text-xs tabular-nums text-faint">{formatDuration(duration)}</span>
          </div>

          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            <Icon name="volume" />
            <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(event) => setVolume(Number(event.target.value))} aria-label="音量" className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-line" />
          </div>

          <button onClick={toggleLyric} aria-label="歌词" className={`rounded-lg p-2 transition-colors hover:bg-hover ${showLyric ? 'text-accent' : 'text-muted'}`}><Icon name="lyric" /></button>
          <button onClick={close} aria-label="关闭播放器" className="hidden rounded-lg p-2 text-muted transition-colors hover:bg-hover hover:text-content sm:block"><Icon name="close" /></button>
        </div>
        {error !== null && (
          <div className="absolute bottom-full right-4 mb-2 rounded-lg border border-danger/40 bg-surface px-3 py-2 text-xs text-danger shadow-lg">{error}</div>
        )}
      </div>
    </>
  );
}
