// 千千音乐插件：公开 web 接口，签名 = md5(排序参数 + 固定 secret)。
import { fetchJson, fetchText } from '../../fetcher';
import { md5 } from '../../md5';
import { bool, cleanText, list, num, str, uniqueArtists } from '../../normalize';
import { emptyPaged } from '../../model';
import type { LyricSource, MediaSource, MediaType, Paged, Quality, Song } from '../../model';
import type { Plugin } from '../types';

const BASE = 'https://api-qianqian.taihe.com';
const APPID = '16073360';
const SECRET = '0b50b02fd0d73a9c4c8c3a781c30845f';
const HEADERS = { Referer: 'https://music.taihe.com/' };

function signedQuery(params: Record<string, string>): string {
  const all: Record<string, string> = { ...params, appid: APPID, timestamp: String(Math.floor(Date.now() / 1000)) };
  const keys = Object.keys(all).sort();
  const raw = keys.map((key) => `${key}=${all[key]}`).join('&') + SECRET;
  const sign = md5(raw);
  const query = Object.entries(all).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
  return `${query}&sign=${sign}`;
}

async function api(path: string, params: Record<string, string>): Promise<any> {
  const data = await fetchJson<any>(`${BASE}${path}?${signedQuery(params)}`, { headers: HEADERS });
  if (data?.state === false) throw new Error('baidu errno ' + num(data?.errno));
  return data;
}

function toSong(raw: any): Song {
  const vip = bool(raw?.isVip) || bool(raw?.isPaid);
  return {
    id: str(raw?.TSID ?? raw?.id),
    platform: 'baidu',
    title: cleanText(raw?.title),
    artist: uniqueArtists(raw?.artist).join(' / '),
    album: cleanText(raw?.albumTitle) || undefined,
    artwork: str(raw?.pic) || undefined,
    duration: num(raw?.duration),
    vip,
  };
}

async function search(query: string, page: number, type: MediaType): Promise<Paged<any>> {
  if (type !== 'music') return emptyPaged();
  const data = await api('/v1/search', { word: query, type: '1', pageNo: String(page), pageSize: '30' });
  const songs = list<any>(data?.data?.typeTrack).map(toSong);
  return { data: songs, isEnd: songs.length < 30, total: num(data?.data?.total, songs.length) };
}

async function getMediaSource(song: Song, quality: Quality): Promise<MediaSource | null> {
  const data = await api('/v1/song/tracklink', { TSID: song.id });
  const raw = data?.data ?? {};
  const url = str(raw?.path);
  if (url === '' || bool(raw?.isVip) || bool(raw?.isPaid)) return null;
  return { url, quality, headers: { ...HEADERS }, bitrate: num(raw?.rate, 128) };
}

async function getLyric(song: Song): Promise<LyricSource | null> {
  const data = await api('/v1/song/tracklink', { TSID: song.id });
  const url = str(data?.data?.lyric);
  if (url === '') return null;
  const rawLrc = await fetchText(url, { headers: HEADERS });
  return rawLrc.trim() === '' ? null : { rawLrc };
}

const plugin: Plugin = {
  platform: 'baidu',
  name: '千千音乐',
  supportedSearchType: ['music'],
  cacheControl: 'no-cache',
  search,
  getMediaSource,
  getLyric,
};

export default plugin;
