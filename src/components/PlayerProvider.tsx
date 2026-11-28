'use client';

// 播放器核心：状态管理与音频控制。
//
// 播放策略（2026-11-28 改）：先向 /api/source 解析出直链，
//   - 上游 CDN 不校验请求头 → <audio> 直接播该直链，音频流不经 Worker
//   - 需要 Referer/Cookie → 回退 /api/proxy 由服务端转发
//   - 直连播放出错 → 自动降级为代理再试一次
// 这样既避开 Cloudflare 出口被上游拒绝的问题，也省掉音频转发的流量与延迟。
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Song } from '@/core/model';

interface SourceResponse {
  url: string;
  headers: Record<string, string>;
  direct: boolean;
  error?: string;
}

interface PlayerValue {
  current: Song | null;
  queue: Song[];
  index: number;
  playing: boolean;
  loading: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  play: (song: Song, queue?: Song[]) => void;
  /** 提前解析播放直链并缓存，点击时可直接开播 */
  prefetch: (song: Song) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  setVolume: (value: number) => void;
  close: () => void;
}

const PlayerContext = createContext<PlayerValue | null>(null);

function songKey(song: Song): string {
  return `${song.platform}:${song.id}`;
}

function sourceQuery(song: Song): string {
  const params = new URLSearchParams({
    platform: song.platform,
    id: song.id,
    quality: 'standard',
  });
  if (song.title) params.set('title', song.title);
  if (song.artist) params.set('artist', song.artist);
  if (song.duration > 0) params.set('duration', String(song.duration));
  return params.toString();
}

function proxyUrl(song: Song): string {
  return `/api/proxy?${sourceQuery(song)}`;
}

/** 系统媒体卡片只认绝对地址；上游给 http 封面时统一升级为 https */
function mediaArtwork(song: Song): Array<{ src: string; sizes?: string; type?: string }> {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const artwork: Array<{ src: string; sizes?: string; type?: string }> = [
    { src: `${origin}/apple-icon.png`, sizes: '180x180', type: 'image/png' },
  ];
  if (song.artwork !== undefined && song.artwork !== '') {
    artwork.unshift({ src: song.artwork.replace(/^http:\/\//i, 'https://'), sizes: '300x300' });
  }
  return artwork;
}

const sourceCache = new Map<string, { data: SourceResponse; at: number }>();
const SOURCE_TTL = 60_000;
const inflightSources = new Map<string, Promise<SourceResponse>>();
const prefetching = new Set<string>();

function cachedSource(song: Song): SourceResponse | undefined {
  const hit = sourceCache.get(songKey(song));
  if (hit !== undefined && Date.now() - hit.at < SOURCE_TTL) return hit.data;
  return undefined;
}

async function resolveSource(song: Song): Promise<SourceResponse> {
  const cached = cachedSource(song);
  if (cached !== undefined) return cached;
  const key = songKey(song);
  const running = inflightSources.get(key);
  if (running !== undefined) return running;
  const task = (async () => {
    const response = await fetch(`/api/source?${sourceQuery(song)}`, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`解析失败 (${response.status})`);
    const data = (await response.json()) as SourceResponse;
    if (typeof data?.url !== 'string' || data.url === '') throw new Error('no-source');
    sourceCache.set(key, { data, at: Date.now() });
    return data;
  })();
  inflightSources.set(key, task);
  try {
    return await task;
  } finally {
    inflightSources.delete(key);
  }
}

/** 预热：不播放，只把直链解析结果放进缓存；重复调用不会重复发请求 */
function warmSource(song: Song): void {
  const key = songKey(song);
  if (cachedSource(song) !== undefined || prefetching.has(key)) return;
  prefetching.add(key);
  void resolveSource(song).catch(() => { /* 预热失败交给真正点击时再试 */ }).finally(() => prefetching.delete(key));
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<Song[]>([]);
  const indexRef = useRef(-1);
  const currentRef = useRef<Song | null>(null);
  const loadToken = useRef(0);
  /** 当前是否处于「直连上游 CDN」模式；直连失败时切代理 */
  const directRef = useRef(false);
  const retriedRef = useRef(false);

  const [queue, setQueue] = useState<Song[]>([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);

  const current = index >= 0 && index < queue.length ? queue[index] : null;

  useEffect(() => {
    queueRef.current = queue;
    indexRef.current = index;
    currentRef.current = current;
  }, [queue, index, current]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = 0.8;
    audioRef.current = audio;

    const onTime = () => setCurrentTime(audio.currentTime);
    const onDuration = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onWaiting = () => setLoading(true);
    const onPlaying = () => { setLoading(false); setError(null); };
    const onEnded = () => {
      const nextIndex = indexRef.current + 1;
      if (nextIndex < queueRef.current.length) setIndex(nextIndex);
      else setPlaying(false);
    };
    const onError = () => {
      const song = currentRef.current;
      // 直连失败 → 换成服务端代理再试一次
      if (song !== null && directRef.current && !retriedRef.current) {
        retriedRef.current = true;
        directRef.current = false;
        audio.src = proxyUrl(song);
        void audio.play().catch(() => { /* 交由下一次 error 处理 */ });
        return;
      }
      setLoading(false);
      setPlaying(false);
      setError('这首暂时播放不了，换一首试试');
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('durationchange', onDuration);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('durationchange', onDuration);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audioRef.current = null;
    };
  }, []);

  /* 移动端媒体卡片：通知栏 / 锁屏 / 车机的标题、封面、播放状态与进度 */
  const lastPositionRef = useRef(-1);

  useEffect(() => {
    lastPositionRef.current = -1;
  }, [current]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || navigator.mediaSession === undefined) return;
    const session = navigator.mediaSession;
    if (current === null) {
      session.metadata = null;
      session.playbackState = 'none';
      return;
    }
    session.metadata = typeof MediaMetadata === 'undefined'
      ? null
      : new MediaMetadata({
          title: current.title || '未知歌曲',
          artist: current.artist || '未知歌手',
          album: current.album || '风听音乐',
          artwork: mediaArtwork(current),
        });
    session.playbackState = playing ? 'playing' : 'paused';
  }, [current, playing]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || navigator.mediaSession === undefined) return;
    const session = navigator.mediaSession;
    if (current === null || duration <= 0 || !('setPositionState' in session)) return;
    const position = Math.min(currentTime, duration);
    const rounded = Math.floor(position);
    if (rounded === lastPositionRef.current) return;
    lastPositionRef.current = rounded;
    try {
      session.setPositionState({ duration, position, playbackRate: 1 });
    } catch { /* 部分浏览器对频繁更新有限制，忽略即可 */ }
  }, [current, currentTime, duration]);

  useEffect(() => {
    if (current === null) return;
    const audio = audioRef.current;
    if (audio === null) return;
    const token = ++loadToken.current;
    retriedRef.current = false;
    setLoading(true);
    setError(null);
    setCurrentTime(0);
    setDuration(0);

    void (async () => {
      try {
        const source = await resolveSource(current);
        if (token !== loadToken.current) return;
        directRef.current = source.direct;
        audio.src = source.direct ? source.url : proxyUrl(current);
      } catch {
        if (token !== loadToken.current) return;
        // 解析层失败也交给代理兜底（代理内部会做跨源匹配）
        directRef.current = false;
        audio.src = proxyUrl(current);
      }
      try {
        await audio.play();
      } catch (err: unknown) {
        if (token !== loadToken.current) return;
        const message = err instanceof Error ? err.message : '';
        if (!message.includes('play()')) setError('点击播放按钮继续');
      }
    })();
  }, [current]);

  const prefetch = useCallback((song: Song) => {
    warmSource(song);
  }, []);

  const play = useCallback((song: Song, nextQueue?: Song[]) => {
    const target = nextQueue ?? [song];
    const found = target.findIndex((item) => songKey(item) === songKey(song));
    const nextIndex = found >= 0 ? found : 0;
    if (currentRef.current !== null && songKey(currentRef.current) === songKey(song)) {
      const audio = audioRef.current;
      if (audio !== null && audio.paused) void audio.play();
      return;
    }
    setQueue(target);
    setIndex(nextIndex);
  }, []);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (audio === null || audio.src === '') return;
    if (audio.paused) void audio.play().catch(() => setError('点击播放按钮继续'));
    else audio.pause();
  }, []);

  const next = useCallback(() => {
    setIndex((value) => Math.min(value + 1, queueRef.current.length - 1));
  }, []);

  const prev = useCallback(() => {
    setIndex((value) => Math.max(value - 1, 0));
  }, []);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (audio !== null && Number.isFinite(seconds)) audio.currentTime = seconds;
  }, []);

  const setVolume = useCallback((value: number) => {
    const audio = audioRef.current;
    if (audio !== null) audio.volume = value;
    setVolumeState(value);
  }, []);

  const close = useCallback(() => {
    const audio = audioRef.current;
    if (audio !== null) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    loadToken.current += 1;
    setQueue([]);
    setIndex(-1);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
  }, []);

  /* 系统媒体卡片上的按钮：播放 / 暂停 / 上一首 / 下一首 / 拖动进度 */
  useEffect(() => {
    if (typeof navigator === 'undefined' || navigator.mediaSession === undefined) return;
    const session = navigator.mediaSession;
    if (!('setActionHandler' in session)) return;
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', () => {
        const audio = audioRef.current;
        if (audio !== null && audio.paused) void audio.play().catch(() => { /* 由播放器提示用户点击 */ });
      }],
      ['pause', () => { audioRef.current?.pause(); }],
      ['previoustrack', () => { prev(); }],
      ['nexttrack', () => { next(); }],
      ['seekto', (details) => { if (typeof details.seekTime === 'number') seek(details.seekTime); }],
      ['seekbackward', (details) => {
        const audio = audioRef.current;
        if (audio !== null) seek(Math.max(0, audio.currentTime - (details.seekOffset ?? 10)));
      }],
      ['seekforward', (details) => {
        const audio = audioRef.current;
        if (audio !== null) {
          const target = audio.currentTime + (details.seekOffset ?? 10);
          seek(Math.min(Number.isFinite(audio.duration) ? audio.duration : target, target));
        }
      }],
    ];
    for (const [action, handler] of handlers) session.setActionHandler(action, handler);
    return () => {
      for (const [action] of handlers) session.setActionHandler(action, null);
    };
  }, [next, prev, seek]);

  return (
    <PlayerContext.Provider
      value={{
        current, queue, index, playing, loading, error, currentTime, duration, volume,
        play, prefetch, toggle, next, prev, seek, setVolume, close,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer(): PlayerValue {
  const value = useContext(PlayerContext);
  if (value === null) throw new Error('usePlayer must be used within PlayerProvider');
  return value;
}

/** 播放条副标题：只给歌手，不暴露来源 */
export function songSubtitle(song: Song): string {
  return song.artist || '未知歌手';
}
