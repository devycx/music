// 米兔音乐插件：站点自身的 /api 接口（搜索 + 酷我直链解析），海外可达。
import { fetchJson } from '../../fetcher';
import { cleanText, list, num, str } from '../../normalize';
import { emptyPaged } from '../../model';
import type { MediaSource, MediaType, Paged, Quality, Song } from '../../model';
import type { Plugin } from '../types';

// 该站 TLS 在 Cloudflare Workers 出口会 525，接口只能走 http
const API = 'http://www.qqmp3.vip';
const HEADERS = { Referer: 'https://www.qqmp3.vip/' };

function toSong(raw: any): Song {
  return {
    id: str(raw?.rid),
    platform: 'qqmp3',
    title: cleanText(raw?.name),
    artist: cleanText(raw?.artist) || '未知歌手',
    artwork: str(raw?.pic) || undefined,
    duration: num(raw?.duration),
  };
}

async function search(query: string, page: number, type: MediaType): Promise<Paged<any>> {
  if (type !== 'music') return emptyPaged();
  const url = `${API}/api/songs.php?type=search&keyword=${encodeURIComponent(query)}&page=${page}`;
  const data = await fetchJson<any>(url, { headers: HEADERS });
  const songs = list<any>(data?.data).map(toSong).filter((song) => song.id !== '');
  return { data: songs, isEnd: songs.length < 50, total: num(data?.total, songs.length) };
}

async function getMediaSource(song: Song, quality: Quality): Promise<MediaSource | null> {
  const level = quality === 'lossless' ? 'hires' : quality === 'high' ? 'exhigh' : 'standard';
  const url = `${API}/api/kw.php?rid=${encodeURIComponent(song.id)}&type=json&level=${level}&lrc=true`;
  const data = await fetchJson<any>(url, { headers: HEADERS });
  const source = str(data?.data?.url);
  if (source === '') return null;
  // kuwo CDN 的 TLS 在 Workers 出口同样 525，明文 http 可用；浏览器侧仍由本站 https 代理
  const audioUrl = source.replace(/^https:\/\/(car-[^/]+\.kuwo\.cn)/, 'http://$1');
  return {
    url: audioUrl,
    headers: { Referer: 'https://www.qqmp3.vip/' },
    quality,
    bitrate: quality === 'lossless' ? 320 : quality === 'high' ? 192 : 128,
  };
}

async function getLyric(song: Song): Promise<{ rawLrc: string } | null> {
  const url = `${API}/api/kw.php?rid=${encodeURIComponent(song.id)}&type=json&level=standard&lrc=true`;
  const data = await fetchJson<any>(url, { headers: HEADERS });
  const rawLrc = str(data?.data?.lrc);
  return rawLrc === '' || rawLrc.includes('失败') ? null : { rawLrc };
}

const plugin: Plugin = {
  platform: 'qqmp3',
  name: '米兔音乐',
  supportedSearchType: ['music'],
  search,
  getMediaSource,
  getLyric,
};

export default plugin;
