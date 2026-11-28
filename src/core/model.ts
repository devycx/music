// 统一领域模型：站点只认这套模型，不绑定任何具体平台。
// 设计参考 MusicFree 的 IMusicItem / IMediaSource，但为 Web 端重新收敛。

// 线上只保留「Workers 出口能出音频」的源：
//   qqmp3  酷我直链，无需请求头，可客户端直连（主力）
//   tencent 搜索/榜单可用，音频靠跨源匹配
//   saavn  海外兜底，CDN 直链可客户端直连
// netease / kugou / baidu 的公开接口在 Cloudflare 出口被拒（搜索全失败），已移除。
export type Platform = 'tencent' | 'saavn' | 'qqmp3';
export type Quality = 'standard' | 'high' | 'lossless';
export type MediaType = 'music' | 'album' | 'artist' | 'playlist';

export const PLATFORMS: Platform[] = ['qqmp3', 'tencent', 'saavn'];
export const QUALITIES: Quality[] = ['standard', 'high', 'lossless'];
/** 仅内部诊断用；界面不展示来源名称 */
export const PLATFORM_LABELS: Record<Platform, string> = {
  tencent: 'QQ音乐',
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
