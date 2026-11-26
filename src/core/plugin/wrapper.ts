/**
 * 插件方法包装层（对应 MusicFree 的 PluginMethodsWrapper）：
 * 业务不直接调插件，所有调用经此处做缓存、并发去重、重试与音质降级。
 */
import { cached, dedupe } from '../cache';
import { emptyPaged, QUALITIES } from '../model';
import type { Album, Artist, LyricSource, MediaSource, MediaType, Paged, Playlist, Quality, Rank, Song } from '../model';
import type { Plugin } from './types';
import { hasAbility } from './types';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class PluginWrapper {
  constructor(readonly plugin: Plugin) {}

  private async retry<T>(fn: () => Promise<T>, times = 2): Promise<T> {
    let last: unknown;
    for (let attempt = 0; attempt <= times; attempt += 1) {
      try {
        return await fn();
      } catch (err) {
        last = err;
        if (attempt < times) await sleep(150 * (attempt + 1));
      }
    }
    throw last;
  }

  async search(query: string, page: number, type: MediaType): Promise<Paged<any>> {
    if (!hasAbility(this.plugin, 'search')) return emptyPaged();
    const key = `search:${this.plugin.platform}:${type}:${page}:${query}`;
    return cached(key, 30_000, () =>
      dedupe(key, () => this.retry(() => this.plugin.search!(query, page, type)))
    );
  }

  /** 解析播放源；失败后按音质阶梯降级 */
  async getMediaSource(song: Song, quality: Quality): Promise<MediaSource | null> {
    const key = `media:${this.plugin.platform}:${song.id}:${quality}`;
    return cached(key, 5 * 60_000, () =>
      dedupe(key, async () => {
        try {
          const source = await this.retry(() => this.plugin.getMediaSource(song, quality), 1);
          if (source !== null) return source;
        } catch {
          /* 走降级 */
        }
        for (const candidate of QUALITIES) {
          if (candidate === quality) continue;
          try {
            const source = await this.plugin.getMediaSource(song, candidate);
            if (source !== null) return { ...source, quality: candidate };
          } catch {
            /* 继续降级 */
          }
        }
        return null;
      })
    );
  }

  async getLyric(song: Song): Promise<LyricSource | null> {
    if (!hasAbility(this.plugin, 'getLyric')) return null;
    const key = `lyric:${this.plugin.platform}:${song.id}`;
    return cached(key, 10 * 60_000, () =>
      dedupe(key, () => this.retry(() => this.plugin.getLyric!(song), 1).catch(() => null))
    );
  }

  async getAlbumInfo(album: Album, page: number): Promise<{ album?: Album; music: Paged<Song> }> {
    if (!hasAbility(this.plugin, 'getAlbumInfo')) return { album, music: emptyPaged() };
    const key = `album:${this.plugin.platform}:${album.id}:${page}`;
    return cached(key, 5 * 60_000, () => dedupe(key, () => this.retry(() => this.plugin.getAlbumInfo!(album, page), 1)));
  }

  async getPlaylistInfo(playlist: Playlist, page: number): Promise<{ playlist?: Playlist; music: Paged<Song> }> {
    if (!hasAbility(this.plugin, 'getPlaylistInfo')) return { playlist, music: emptyPaged() };
    const key = `playlist:${this.plugin.platform}:${playlist.id}:${page}`;
    return cached(key, 5 * 60_000, () => dedupe(key, () => this.retry(() => this.plugin.getPlaylistInfo!(playlist, page), 1)));
  }

  async getArtistWorks(artist: Artist, page: number, type: MediaType): Promise<Paged<any>> {
    if (!hasAbility(this.plugin, 'getArtistWorks')) return emptyPaged();
    const key = `artist:${this.plugin.platform}:${artist.id}:${type}:${page}`;
    return cached(key, 5 * 60_000, () => dedupe(key, () => this.retry(() => this.plugin.getArtistWorks!(artist, page, type), 1)));
  }

  async getTopLists(): Promise<Rank[]> {
    if (!hasAbility(this.plugin, 'getTopLists')) return [];
    const key = `ranks:${this.plugin.platform}`;
    return cached(key, 10 * 60_000, () => dedupe(key, () => this.retry(() => this.plugin.getTopLists!(), 1).catch(() => [])));
  }

  async getTopListDetail(rank: Rank, page: number): Promise<Paged<Song>> {
    if (!hasAbility(this.plugin, 'getTopListDetail')) return emptyPaged();
    const key = `rank:${this.plugin.platform}:${rank.id}:${page}`;
    return cached(key, 5 * 60_000, () => dedupe(key, () => this.retry(() => this.plugin.getTopListDetail!(rank, page), 1)));
  }

  async getRecommendSheetTags(): Promise<Array<{ id: string; name: string }>> {
    if (!hasAbility(this.plugin, 'getRecommendSheetTags')) return [];
    const key = `tags:${this.plugin.platform}`;
    return cached(key, 30 * 60_000, () => dedupe(key, () => this.retry(() => this.plugin.getRecommendSheetTags!(), 1).catch(() => [])));
  }

  async getRecommendSheetsByTag(tagId: string, page: number): Promise<Paged<Playlist>> {
    if (!hasAbility(this.plugin, 'getRecommendSheetsByTag')) return emptyPaged();
    const key = `recommend:${this.plugin.platform}:${tagId}:${page}`;
    return cached(key, 5 * 60_000, () => dedupe(key, () => this.retry(() => this.plugin.getRecommendSheetsByTag!(tagId, page), 1)));
  }
}
