// 插件协议：音源插件实现这个接口，站点核心不感知任何平台细节。
// 设计参考 MusicFree 的 IPluginDefine（可选方法 + 统一返回结构）。
import type { Album, Artist, LyricSource, MediaSource, MediaType, Paged, Playlist, Quality, Rank, Song } from '../model';

export interface Plugin {
  /** 平台标识（同时作为主键与 song.platform） */
  platform: Rank['platform'];
  /** 展示名 */
  name: string;
  /** 搜索支持的类型 */
  supportedSearchType?: MediaType[];
  /** 缓存策略 */
  cacheControl?: 'cache' | 'no-cache' | 'no-store';

  search(query: string, page: number, type: MediaType): Promise<Paged<any>>;
  getMediaSource(song: Song, quality: Quality): Promise<MediaSource | null>;

  getLyric?(song: Song): Promise<LyricSource | null>;
  getAlbumInfo?(album: Album, page: number): Promise<{ album?: Album; music: Paged<Song> }>;
  getPlaylistInfo?(playlist: Playlist, page: number): Promise<{ playlist?: Playlist; music: Paged<Song> }>;
  getArtistWorks?(artist: Artist, page: number, type: MediaType): Promise<Paged<any>>;
  getTopLists?(): Promise<Rank[]>;
  getTopListDetail?(rank: Rank, page: number): Promise<Paged<Song>>;
  getRecommendSheetTags?(): Promise<Array<{ id: string; name: string }>>;
  getRecommendSheetsByTag?(tagId: string, page: number): Promise<Paged<Playlist>>;
}

export type PluginAbility = 'search' | 'getMediaSource' | 'getLyric' | 'getAlbumInfo' | 'getPlaylistInfo' | 'getArtistWorks' | 'getTopLists' | 'getTopListDetail' | 'getRecommendSheetTags' | 'getRecommendSheetsByTag';

export function hasAbility(plugin: Plugin, ability: PluginAbility): boolean {
  return typeof (plugin as any)[ability] === 'function';
}
