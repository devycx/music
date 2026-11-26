// 酷狗插件：song_search_v2 + m.kugou.com 播放接口 + mobilecdn 榜单/歌单。
import { fetchJson } from '../../fetcher';
import { md5 } from '../../md5';
import { cleanText, decodeBase64Utf8, list, num, splitArtists, str } from '../../normalize';
import { emptyPaged } from '../../model';
import type { LyricSource, MediaSource, MediaType, Paged, Playlist, Quality, Rank, Song } from '../../model';
import type { Plugin } from '../types';

const SEARCH = 'https://songsearch.kugou.com/song_search_v2';
const PLAY = 'https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=';
const CDN = 'https://mobilecdn.kugou.com/api/v3';
const MID = md5(String(Date.now()) + Math.random().toString(36).slice(2));
const HEADERS = { Referer: 'https://www.kugou.com/', Cookie: `kg_mid=${MID}; kg_dfid=-` };

function splitFilename(value: string): { artist: string; title: string } {
  const raw = cleanText(value);
  const index = raw.indexOf(' - ');
  if (index < 0) return { artist: '', title: raw };
  return { artist: splitArtists(raw.slice(0, index)).join(' / '), title: raw.slice(index + 3) };
}

function imageUrl(value: unknown): string | undefined {
  const raw = str(value);
  return raw === '' ? undefined : raw.replace('{size}', '240');
}

function toSong(raw: any): Song {
  const filename = str(raw?.filename ?? raw?.FileName);
  const parsed = filename === '' ? { artist: '', title: '' } : splitFilename(filename);
  const pay = num(raw?.PayType ?? raw?.pay_type ?? raw?.privilege ?? 0);
  return {
    id: str(raw?.FileHash ?? raw?.hash ?? raw?.Hash),
    platform: 'kugou',
    title: cleanText(raw?.SongName ?? raw?.songname ?? parsed.title),
    artist: parsed.artist || splitArtists(raw?.SingerName ?? raw?.singername).join(' / '),
    album: cleanText(raw?.AlbumName ?? raw?.album_name) || undefined,
    artwork: imageUrl(raw?.Image ?? raw?.imgurl ?? raw?.img ?? raw?.album_img),
    duration: num(raw?.Duration ?? raw?.duration),
    vip: pay !== 0,
  };
}

async function search(query: string, page: number, type: MediaType): Promise<Paged<any>> {
  if (type !== 'music') return emptyPaged();
  const params = new URLSearchParams({
    keyword: query, page: String(page), pagesize: '30', platform: 'WebFilter', userid: '-1',
    clientver: '2000', iscorrection: '1', privilege_filter: '0', filter: '10', area_code: '1',
    token: '', appid: '1014',
  });
  const data = await fetchJson<any>(`${SEARCH}?${params.toString()}`, { headers: HEADERS });
  const songs = list<any>(data?.data?.lists).map(toSong);
  return { data: songs, isEnd: songs.length < 30, total: num(data?.data?.total, songs.length) };
}

async function getMediaSource(song: Song, quality: Quality): Promise<MediaSource | null> {
  const data = await fetchJson<any>(PLAY + encodeURIComponent(song.id), { headers: HEADERS });
  const url = str(data?.url);
  if (url === '') return null;
  return { url, quality, headers: { ...HEADERS }, bitrate: num(data?.bitRate, 128) };
}

async function getLyric(song: Song): Promise<LyricSource | null> {
  const searchData = await fetchJson<any>(`https://krcs.kugou.com/search?ver=1&man=yes&client=mobi&keyword=&duration=&hash=${encodeURIComponent(song.id)}`, { headers: HEADERS });
  const candidate = list<any>(searchData?.candidates)[0];
  if (candidate === undefined) return null;
  const dl = await fetchJson<any>(`https://lyrics.kugou.com/download?ver=1&client=pc&id=${encodeURIComponent(str(candidate?.id))}&accesskey=${encodeURIComponent(str(candidate?.accesskey))}&fmt=lrc&charset=utf8`, { headers: HEADERS });
  const rawLrc = decodeBase64Utf8(str(dl?.content));
  return rawLrc.trim() === '' ? null : { rawLrc };
}

async function getPlaylistInfo(target: Playlist, page: number) {
  const data = await fetchJson<any>(`${CDN}/special/song?specialid=${encodeURIComponent(target.id)}&page=${page}&pagesize=50&format=json`, { headers: HEADERS });
  const info = await fetchJson<any>(`${CDN}/special/info?specialid=${encodeURIComponent(target.id)}&format=json`, { headers: HEADERS });
  const meta = info?.data ?? {};
  const songs = list<any>(data?.data?.info).map(toSong);
  const total = num(meta?.songcount, num(data?.data?.total, songs.length));
  return {
    playlist: { ...target, title: cleanText(meta?.specialname), creator: cleanText(meta?.nickname) || undefined, cover: imageUrl(meta?.imgurl), count: total },
    music: { data: songs, isEnd: page * 50 >= total, total },
  };
}

async function getTopLists(): Promise<Rank[]> {
  const data = await fetchJson<any>(`${CDN}/rank/list?format=json&withsong=1`, { headers: HEADERS });
  return list<any>(data?.data?.info).map((item: any) => ({
    id: str(item?.rankid), platform: 'kugou' as const,
    title: cleanText(item?.rankname), cover: str(item?.imgurl) || undefined,
    updateAt: cleanText(item?.update_frequency) || undefined,
  }));
}

async function getTopListDetail(rank: Rank, page: number): Promise<Paged<Song>> {
  const data = await fetchJson<any>(`${CDN}/rank/song?rankid=${encodeURIComponent(rank.id)}&page=${page}&pagesize=50&format=json`, { headers: HEADERS });
  const songs = list<any>(data?.data?.info).map(toSong);
  return { data: songs, isEnd: songs.length < 50, total: num(data?.data?.total) };
}

const plugin: Plugin = {
  platform: 'kugou',
  name: '酷狗音乐',
  supportedSearchType: ['music'],
  search,
  getMediaSource,
  getLyric,
  getPlaylistInfo,
  getTopLists,
  getTopListDetail,
};

export default plugin;
