// 网易云插件：匿名 /api/* 接口，无 weapi 加密。
import { fetchJson } from '../../fetcher';
import { cleanText, list, msToSec, num, str, uniqueArtists } from '../../normalize';
import { emptyPaged } from '../../model';
import type { Album, LyricSource, MediaSource, MediaType, Paged, Playlist, Quality, Rank, Song } from '../../model';
import type { Plugin } from '../types';

const BASE = 'https://music.163.com';
const HEADERS = { Referer: 'https://music.163.com/', Cookie: 'os=pc; appver=2.9.7' };
const BITRATE: Record<Quality, number> = { standard: 128000, high: 320000, lossless: 999000 };

function isFree(fee: unknown): boolean {
  const value = num(fee, 1);
  return value === 0 || value === 8;
}

function toSong(raw: any): Song {
  const album = raw?.album ?? raw?.al ?? {};
  return {
    id: str(raw?.id),
    platform: 'netease',
    title: cleanText(raw?.name),
    artist: uniqueArtists(raw?.artists ?? raw?.ar).join(' / '),
    album: cleanText(album?.name) || undefined,
    artwork: str(album?.picUrl) || undefined,
    duration: msToSec(raw?.duration ?? raw?.dt),
    vip: !isFree(raw?.fee),
  };
}

async function fetchSongs(ids: string[]): Promise<Song[]> {
  const out: Song[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const data = await fetchJson<any>(`${BASE}/api/song/detail?ids=[${chunk.join(',')}]`, { headers: HEADERS });
    for (const item of list<any>(data?.songs)) out.push(toSong(item));
  }
  return out;
}

function toPlaylist(raw: any): Playlist {
  return {
    id: str(raw?.id),
    platform: 'netease',
    title: cleanText(raw?.name),
    creator: cleanText(raw?.creator?.nickname) || undefined,
    cover: str(raw?.coverImgUrl) || undefined,
    count: num(raw?.trackCount),
  };
}

async function search(query: string, page: number, type: MediaType): Promise<Paged<any>> {
  const offset = (page - 1) * 30;
  const searchType = type === 'music' ? 1 : type === 'album' ? 10 : type === 'artist' ? 100 : 1000;
  const url = `${BASE}/api/search/get/web?csrf_token=&s=${encodeURIComponent(query)}&type=${searchType}&offset=${offset}&limit=30&total=true`;
  const data = await fetchJson<any>(url, { headers: HEADERS });
  const result = data?.result ?? {};

  if (type === 'music') {
    const songs = list<any>(result.songs).map(toSong);
    const ids = songs.map((song) => song.id).filter(Boolean);
    if (ids.length > 0) {
      try {
        const detailed = await fetchSongs(ids);
        const map = new Map(detailed.map((song) => [song.id, song]));
        songs.forEach((song, index) => {
          const full = map.get(song.id);
          if (full !== undefined) songs[index] = { ...song, ...full };
        });
      } catch { /* 详情失败不阻塞搜索 */ }
    }
    return { data: songs, isEnd: songs.length < 30, total: num(result.songCount, songs.length) };
  }
  if (type === 'playlist') {
    const data2 = list<any>(result.playlists).map(toPlaylist);
    return { data: data2, isEnd: data2.length < 30, total: num(result.playlistCount, data2.length) };
  }
  if (type === 'album') {
    const data2 = list<any>(result.albums).map((raw: any) => ({
      id: str(raw?.id), platform: 'netease' as const, title: cleanText(raw?.name),
      artist: uniqueArtists(raw?.artists).join(' / '), artwork: str(raw?.picUrl) || undefined,
    })) satisfies Album[];
    return { data: data2, isEnd: data2.length < 30, total: num(result.albumCount, data2.length) };
  }
  const data2 = list<any>(result.artists).map((raw: any) => ({
    id: str(raw?.id), platform: 'netease' as const, name: cleanText(raw?.name),
    avatar: str(raw?.picUrl) || undefined,
  }));
  return { data: data2, isEnd: data2.length < 30, total: num(result.artistCount, data2.length) };
}

async function getMediaSource(song: Song, quality: Quality): Promise<MediaSource | null> {
  const br = BITRATE[quality];
  const data = await fetchJson<any>(`${BASE}/api/song/enhance/player/url?ids=[${encodeURIComponent(song.id)}]&br=${br}`, { headers: HEADERS });
  const item = list<any>(data?.data)[0];
  const url = str(item?.url);
  const trial = item?.freeTrialInfo !== null && item?.freeTrialInfo !== undefined;
  if (url === '' || trial || !isFree(item?.fee)) return null;
  return {
    url,
    quality,
    headers: { Referer: 'https://music.163.com/' },
    bitrate: Math.round(num(item?.br, br) / 1000),
  };
}

async function getLyric(song: Song): Promise<LyricSource | null> {
  const data = await fetchJson<any>(`${BASE}/api/song/lyric?id=${encodeURIComponent(song.id)}&lv=-1&kv=-1&tv=-1`, { headers: HEADERS });
  const rawLrc = str(data?.lrc?.lyric);
  if (rawLrc === '') return null;
  return { rawLrc, translation: str(data?.tlyric?.lyric) || undefined };
}

async function getPlaylistInfo(target: Playlist, page: number) {
  const data = await fetchJson<any>(`${BASE}/api/v6/playlist/detail`, {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'id=' + encodeURIComponent(target.id),
  });
  const item = data?.playlist;
  if (item === undefined) return { playlist: undefined, music: emptyPaged<Song>() };
  const trackIds = list<any>(item?.trackIds).map((entry: any) => str(entry?.id)).filter(Boolean);
  const total = num(item?.trackCount, trackIds.length);
  const ids = trackIds.slice((page - 1) * 50, page * 50);
  const music = ids.length > 0
    ? { data: await fetchSongs(ids), isEnd: page * 50 >= total, total }
    : { data: list<any>(item?.tracks).slice(0, 50).map(toSong), isEnd: true, total };
  return { playlist: { ...toPlaylist(item), id: target.id }, music };
}

async function getTopLists(): Promise<Rank[]> {
  const data = await fetchJson<any>(`${BASE}/api/toplist`, { headers: HEADERS });
  return list<any>(data?.list).map((item: any) => ({
    id: str(item?.id), platform: 'netease' as const,
    title: cleanText(item?.name), cover: str(item?.coverImgUrl) || undefined,
    updateAt: cleanText(item?.updateFrequency) || undefined,
  }));
}

async function getTopListDetail(rank: Rank, page: number): Promise<Paged<Song>> {
  const { playlist, music } = await getPlaylistInfo({ id: rank.id, platform: 'netease', title: rank.title }, page);
  return { ...music, total: playlist?.count ?? music.total };
}

const plugin: Plugin = {
  platform: 'netease',
  name: '网易云音乐',
  supportedSearchType: ['music', 'album', 'artist', 'playlist'],
  cacheControl: 'no-cache',
  search,
  getMediaSource,
  getLyric,
  getPlaylistInfo,
  getTopLists,
  getTopListDetail,
};

export default plugin;
