'use client';

// 播放器核心：状态管理与音频控制。只请求本站 /api/proxy，
// 音源解析、防盗链请求头、跨平台换源全部由服务端插件层完成。
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Song } from '@/core/model';
import { PLATFORM_LABELS } from '@/core/model';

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

function proxyUrl(song: Song): string {
  const params = new URLSearchParams({
    platform: song.platform,
    id: song.id,
    quality: 'standard',
  });
  if (song.title) params.set('title', song.title);
  if (song.artist) params.set('artist', song.artist);
  if (song.duration > 0) params.set('duration', String(song.duration));
  return `/api/proxy?${params.toString()}`;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<Song[]>([]);
  const indexRef = useRef(-1);
  const currentRef = useRef<Song | null>(null);
  const loadToken = useRef(0);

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

  // Audio 实例只创建一次；事件回调通过 ref 读取最新状态，避免闭包过期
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
    const onPlaying = () => setLoading(false);
    const onEnded = () => {
      const nextIndex = indexRef.current + 1;
      if (nextIndex < queueRef.current.length) setIndex(nextIndex);
      else setPlaying(false);
    };
    const onError = () => {
      setLoading(false);
      setPlaying(false);
      setError('音源播放失败，可能已失效或需要会员');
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

  useEffect(() => {
    if (current === null) return;
    const audio = audioRef.current;
    if (audio === null) return;
    const token = ++loadToken.current;
    setLoading(true);
    setError(null);
    setCurrentTime(0);
    setDuration(0);
    audio.src = proxyUrl(current);
    audio.load();
    void audio.play().catch((err: unknown) => {
      if (token !== loadToken.current) return;
      const message = err instanceof Error ? err.message : '播放被浏览器阻止';
      setError(message.includes('play()') ? '点击播放按钮继续' : message);
    });
  }, [current]);

  const play = useCallback(
    (song: Song, nextQueue?: Song[]) => {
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
    },
    []
  );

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

  return (
    <PlayerContext.Provider
      value={{
        current, queue, index, playing, loading, error, currentTime, duration, volume,
        play, toggle, next, prev, seek, setVolume, close,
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

export function songSubtitle(song: Song): string {
  return `${song.artist || '未知歌手'} · ${PLATFORM_LABELS[song.platform]}`;
}
