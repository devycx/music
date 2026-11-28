/**
 * 统一服务层：聚合多插件，对外提供站点唯一的业务入口。
 * 换源（alternative plugin）在此实现：本平台解析失败时，跨平台按曲名/歌手/时长匹配替代音源。
 */
import './plugin/builtin';
import { emptyPaged, PLATFORMS } from './model';
import type { MediaSource, MediaType, Paged, Platform, Quality, SearchResult, Song } from './model';
import { getPlugin, listPlugins, pluginsWithAbility } from './plugin/registry';
import type { Plugin } from './plugin/types';
import { hasAbility } from './plugin/types';
import { PluginWrapper } from './plugin/wrapper';

function wrapperOf(platform: Platform): PluginWrapper | null {
  const plugin = getPlugin(platform);
  return plugin === undefined ? null : new PluginWrapper(plugin);
}

function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/[\s（）()【】\[\]-]/g, '');
}

export async function search(query: string, type: MediaType, page: number, platform?: Platform): Promise<SearchResult> {
  const targets = platform !== undefined
    ? [platform]
    : pluginsWithAbility('search')
        .filter((plugin) => plugin.supportedSearchType === undefined || plugin.supportedSearchType.includes(type))
        .map((plugin) => plugin.platform);

  const result: SearchResult = {
    music: emptyPaged(),
    album: emptyPaged(),
    artist: emptyPaged(),
    playlist: emptyPaged(),
  };
  const failed: Platform[] = [];

  const settled = await Promise.allSettled(
    targets.map(async (target) => {
      const wrapper = wrapperOf(target);
      if (wrapper === null) throw new Error('plugin not found: ' + target);
      return wrapper.search(query, page, type) as Promise<Paged<any>>;
    })
  );

  settled.forEach((item, index) => {
    const target = targets[index];
    if (item.status === 'fulfilled') {
      const pageData = item.value;
      const slot = result[type] as Paged<any>;
      slot.data.push(...pageData.data);
      slot.total = (slot.total ?? 0) + (pageData.total ?? pageData.data.length);
      slot.isEnd = slot.isEnd && pageData.isEnd;
      if (pageData.failed !== undefined) failed.push(...pageData.failed);
    } else {
      failed.push(target);
    }
  });

  result[type].failed = failed;

  // 单曲结果跨源去重：同一首在不同源各出现一次会让列表看起来很乱，
  // 而且用户无从分辨。保留先命中者（插件注册顺序把可直连播的源排在前）。
  if (type === 'music') {
    const seen = new Set<string>();
    const deduped: Song[] = [];
    for (const song of result.music.data as Song[]) {
      const key = `${normalizeTitle(song.title)}|${normalizeTitle(song.artist)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(song);
    }
    result.music.data = deduped;
    result.music.total = deduped.length;
  }

  return result;
}

export async function getRankList(platform?: Platform) {
  const targets = platform !== undefined ? [platform] : pluginsWithAbility('getTopLists').map((plugin) => plugin.platform);
  const settled = await Promise.allSettled(
    targets.map(async (target) => (wrapperOf(target) as PluginWrapper).getTopLists())
  );
  const ranks = [];
  for (const item of settled) {
    if (item.status === 'fulfilled') ranks.push(...item.value);
  }
  return ranks;
}

export async function getRankDetail(platform: Platform, id: string, page: number): Promise<Paged<Song>> {
  const wrapper = wrapperOf(platform);
  if (wrapper === null || !hasAbility(wrapper.plugin, 'getTopListDetail')) return emptyPaged();
  return wrapper.getTopListDetail({ id, platform, title: '' }, page);
}

export async function getPlaylist(platform: Platform, id: string, page: number) {
  const wrapper = wrapperOf(platform);
  if (wrapper === null || !hasAbility(wrapper.plugin, 'getPlaylistInfo')) return { playlist: undefined, music: emptyPaged<Song>() };
  return wrapper.getPlaylistInfo({ id, platform, title: '' }, page);
}

export async function getAlbum(platform: Platform, id: string, page: number) {
  const wrapper = wrapperOf(platform);
  if (wrapper === null || !hasAbility(wrapper.plugin, 'getAlbumInfo')) return { album: undefined, music: emptyPaged<Song>() };
  return wrapper.getAlbumInfo({ id, platform, title: '', artist: '' }, page);
}

export async function getArtist(platform: Platform, id: string, page: number, type: MediaType) {
  const wrapper = wrapperOf(platform);
  if (wrapper === null || !hasAbility(wrapper.plugin, 'getArtistWorks')) return emptyPaged();
  return wrapper.getArtistWorks({ id, platform, name: '' }, page, type);
}

export async function getLyric(platform: Platform, id: string, hint?: { title?: string; artist?: string }) {
  const wrapper = wrapperOf(platform);
  if (wrapper === null || !hasAbility(wrapper.plugin, 'getLyric')) return null;
  const song: Song = {
    id,
    platform,
    title: hint?.title ?? '',
    artist: hint?.artist ?? '',
    duration: 0,
  };
  return wrapper.getLyric(song);
}

type MediaHit = { source: MediaSource; from: Platform };

/** 把「没命中」转成 rejection，供 Promise.any 竞速使用 */
async function firstHit(attempts: Array<Promise<MediaHit | null>>): Promise<MediaHit | null> {
  if (attempts.length === 0) return null;
  // 需要请求头的源只能走 /api/proxy，而 Workers 出口常被上游 TLS 拒绝（实测 525），
  // 因此先竞速可直连的源，只有全部失败时才退回去用它。
  let needsProxy: MediaHit | null = null;
  const winner = await Promise.any(
    attempts.map(async (attempt) => {
      const hit = await attempt;
      if (hit === null) throw new Error('miss');
      if (Object.keys(hit.source.headers ?? {}).length > 0) {
        if (needsProxy === null) needsProxy = hit;
        throw new Error('needs-proxy');
      }
      return hit;
    })
  ).catch(() => null);
  return winner ?? needsProxy;
}

/** 解析播放源：本平台优先（短暂优先窗口），同时竞速跨平台换源，谁先出直链用谁 */
export async function resolveMedia(
  platform: Platform,
  id: string,
  quality: Quality,
  hint?: { title?: string; artist?: string; duration?: number }
): Promise<{ source: MediaSource; from: Platform } | null> {
  const song: Song = {
    id,
    platform,
    title: hint?.title ?? '',
    artist: hint?.artist ?? '',
    duration: hint?.duration ?? 0,
  };

  const own = wrapperOf(platform);
  const ownAttempt: Promise<MediaHit | null> | null = own === null
    ? null
    : own.getMediaSource(song, quality)
        .then((source) => (source === null ? null : { source, from: platform }))
        .catch(() => null);

  // 本平台有 200ms 优先窗口：能直接出链就不需要惊动其它源
  if (ownAttempt !== null) {
    const early = await Promise.race([
      ownAttempt,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 200)),
    ]);
    // 只有无需请求头（浏览器可直连）的结果才立刻返回；需要头的留给兜底
    if (early !== null && Object.keys(early.source.headers ?? {}).length === 0) return early;
  }

  // alternative plugin：按曲名 + 歌手 + 时长匹配可播放的替代源；并行竞速，先成功者胜出
  const title = normalizeTitle(song.title);
  const attempts: Array<Promise<MediaHit | null>> = ownAttempt === null ? [] : [ownAttempt];
  const candidates: Plugin[] = listPlugins().filter(
    (plugin) =>
      plugin.platform !== platform &&
      hasAbility(plugin, 'search') &&
      hasAbility(plugin, 'getMediaSource') &&
      (plugin.supportedSearchType === undefined || plugin.supportedSearchType.includes('music'))
  );
  for (const candidate of candidates) {
    attempts.push((async (): Promise<MediaHit | null> => {
      try {
        const wrapper = new PluginWrapper(candidate);
        const searched = await wrapper.search(`${song.artist} ${song.title}`.trim(), 1, 'music');
        const match =
          searched.data.find((item: Song) => {
            const sameTitle = title === '' || normalizeTitle(item.title) === title;
            // 候选源常拿不到时长（qqmp3 上游不返回），此时不能因时长缺失而否决
            const sameDuration =
              song.duration === 0 || item.duration === 0 || Math.abs(item.duration - song.duration) <= 3;
            return sameTitle && sameDuration;
          }) ?? searched.data[0];
        if (match === undefined) return null;
        const source = await wrapper.getMediaSource(match as Song, quality);
        return source === null ? null : { source, from: candidate.platform };
      } catch {
        return null;
      }
    })());
  }
  return firstHit(attempts);
}

export function supportedPlatforms(): Platform[] {
  return PLATFORMS.filter((platform) => getPlugin(platform) !== undefined);
}

export function pluginMeta() {
  return listPlugins().map((plugin) => ({ platform: plugin.platform, name: plugin.name }));
}
