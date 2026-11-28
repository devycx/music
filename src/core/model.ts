// 统一领域模型：站点只认这套模型，不绑定任何具体平台。
// 设计参考 MusicFree 的 IMusicItem / IMediaSource，但为 Web 端重新收敛。

export type Platform = 'netease' | 'tencent' | 'kugou' | 'baidu' | 'saavn' | 'qqmp3';
export type Quality = 'standard' | 'high' | 'lossless';
export type MediaType = 'music' | 'album' | 'artist' | 'playlist';

export const PLATFORMS: Platform[] = ['netease', 'tencent', 'kugou', 'baidu', 'saavn', 'qqmp3'];
export const QUALITIES: Quality[] = ['standard', 'high', 'lossless'];
export const PLATFORM_LABELS: Record<Platform, string> = {
  netease: '网易云',
  tencent: 'QQ音乐',
  kugou: '酷狗',
  baidu: '千千',
  saavn: 'JioSaavn',
  qqmp3: '米兔音乐',
};
export const QUALITY_LABELS: Record<Quality, string> = {
  standard: '标准',
  high: '高品质',
  lossless: '无损',
};

/** 播放源：带请求头，解决第三方防盗链（对应 MusicFree 的 IMediaSource） */
export interface MediaSource {
  url: string;
  headers?: Record<string, string>;
  userAgent?: string;
  quality: Quality;
  bitrate?: number;
}

export interface Song {
  id: string;
  platform: Platform;
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  duration: number;
  vip?: boolean;
  source?: Partial<Record<Quality, MediaSource>>;
}

export interface Album {
  id: string;
  platform: Platform;
  title: string;
  artist: string;
  artwork?: string;
}

export interface Artist {
  id: string;
  platform: Platform;
  name: string;
  avatar?: string;
}

export interface Playlist {
  id: string;
  platform: Platform;
  title: string;
  creator?: string;
  cover?: string;
  count?: number;
}

export interface Rank {
  id: string;
  platform: Platform;
  title: string;
  cover?: string;
  updateAt?: string;
}

export interface LyricSource {
  rawLrc: string;
  translation?: string;
}

export interface Paged<T> {
  data: T[];
  isEnd: boolean;
  total?: number;
  failed?: Platform[];
}

export interface SearchResult {
  music: Paged<Song>;
  album: Paged<Album>;
  artist: Paged<Artist>;
  playlist: Paged<Playlist>;
}

export function emptyPaged<T>(): Paged<T> {
  return { data: [], isEnd: true };
}

export function isPlatform(value: unknown): value is Platform {
  return typeof value === 'string' && (PLATFORMS as string[]).includes(value);
}

export function isQuality(value: unknown): value is Quality {
  return typeof value === 'string' && (QUALITIES as string[]).includes(value);
}

export function isMediaType(value: unknown): value is MediaType {
  return value === 'music' || value === 'album' || value === 'artist' || value === 'playlist';
}
