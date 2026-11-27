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

  if (lines.length === 0) return <div className="py-10 text-center text-body text-faint">暂无歌词</div>;

  return (
    <div className="h-[420px] overflow-y-auto px-5 py-4">
      {lines.map((line, index) => (
        <div
          key={`${line.time}-${index}`}
          ref={index === active ? activeRef : undefined}
          className={`py-2 text-center text-sm transition-colors duration-200 ${index === active ? 'font-semibold text-accent' : 'text-faint'}`}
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

  const progressPercent = duration > 0 ? Math.min((currentTime / duration) * 100, 100) : 0;

  return (
    <>
      {showLyric && (
        <aside className="fixed bottom-36 right-4 z-50 w-[min(90vw,380px)] animate-slide-up overflow-hidden rounded-xl border border-line bg-card shadow-card-hover backdrop-blur-xl lg:bottom-24">
          <div className="flex items-center justify-between border-b border-line/60 px-5 py-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{current.title}</div>
              <div className="truncate text-meta text-muted">{songSubtitle(current)}</div>
            </div>
            <button onClick={toggleLyric} aria-label="关闭歌词" className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-hover hover:text-content">
              <Icon name="close" />
            </button>
          </div>
          <LyricPanel />
        </aside>
      )}

      {/* Apple 式底部细条：移动端悬浮在玻璃 tab bar 之上，桌面端贴底 */}
      <div className="fixed bottom-[88px] left-0 right-0 z-40 border-t border-line/70 bg-card/92 backdrop-blur-xl lg:bottom-0">
        {/* 移动端顶部细进度线 */}
        <div
          className="absolute inset-x-0 top-0 h-[2px] md:hidden"
          style={{ background: `linear-gradient(to right, rgb(var(--c-accent)) ${progressPercent}%, rgb(var(--c-line)) ${progressPercent}%)` }}
          aria-hidden="true"
        />
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4 sm:gap-4 lg:px-10">
          <button onClick={toggleLyric} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left" aria-label="查看歌词">
            {current.artwork ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={current.artwork}
                alt=""
                className={`h-11 w-11 shrink-0 rounded-md object-cover ${playing ? 'ring-2 ring-accent/50' : 'ring-1 ring-line/70'}`}
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-hover text-faint">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <circle cx="7.5" cy="17" r="2.4" fill="currentColor" stroke="none" />
                  <circle cx="16.5" cy="15" r="2.4" fill="currentColor" stroke="none" />
                  <path d="M9.9 17V5.8l9-1.8V15" />
                </svg>
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-medium" title={current.title}>{current.title}</div>
              <div className="truncate text-meta text-muted">{songSubtitle(current)}</div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button onClick={prev} aria-label="上一首" className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-hover hover:text-content"><Icon name="prev" /></button>
            <button onClick={toggle} aria-label={playing ? '暂停' : '播放'} className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-white transition-colors duration-150 hover:bg-accent-hover">
              {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Icon name={playing ? 'pause' : 'play'} />}
            </button>
            <button onClick={next} aria-label="下一首" className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-hover hover:text-content"><Icon name="next" /></button>
          </div>

          <div className="hidden flex-1 items-center gap-2 md:flex">
            <span className="w-10 text-right text-meta tabular-nums text-faint">{formatDuration(currentTime)}</span>
            <input
              type="range" min={0} max={duration || 1} step={1} value={Math.min(currentTime, duration || 1)}
              onChange={(event) => seek(Number(event.target.value))} aria-label="播放进度"
              className="h-1 w-full cursor-pointer appearance-none rounded-full bg-line"
            />
            <span className="w-10 text-meta tabular-nums text-faint">{formatDuration(duration)}</span>
          </div>

          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            <Icon name="volume" />
            <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(event) => setVolume(Number(event.target.value))} aria-label="音量" className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-line" />
          </div>

          <button onClick={toggleLyric} aria-label="歌词" className={`hidden h-11 w-11 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-hover sm:flex ${showLyric ? 'text-accent' : 'text-muted'}`}><Icon name="lyric" /></button>
          <button onClick={close} aria-label="关闭播放器" className="hidden h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-hover hover:text-content sm:flex"><Icon name="close" /></button>
        </div>
        {error !== null && (
          <div className="absolute bottom-full right-4 mb-2 rounded-lg border border-line bg-card px-3 py-2 text-meta text-danger shadow-card-hover">{error}</div>
        )}
      </div>
    </>
  );
}
