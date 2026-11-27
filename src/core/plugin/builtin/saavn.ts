// JioSaavn 海外音源插件：公开 API、无需 key，返回可播放的 CDN 直链。
// 作为跨平台换源的海外兜底：国内源拿不到音源时按曲名/时长匹配这里的结果。
import { fetchJson } from '../../fetcher';
import { cleanText, list, num, str, uniqueArtists } from '../../normalize';
import { emptyPaged } from '../../model';
import type { MediaSource, MediaType, Paged, Quality, Song } from '../../model';
import type { Plugin } from '../types';

const API = 'https://saavnx.vercel.app/api';

function toSong(raw: any): Song {
  const images = list<any>(raw?.image);
  const artwork = str(images[images.length - 1]?.url);
  const artists = uniqueArtists(raw?.artists?.primary ?? raw?.artists?.all);
  return {
    id: str(raw?.id),
    platform: 'saavn',
    title: cleanText(raw?.name),
    artist: artists.join(' / ') || cleanText(raw?.subtitle),
    album: cleanText(raw?.album?.name) || undefined,
    artwork: artwork === '' ? undefined : artwork,
    duration: num(raw?.duration),
    vip: false,
  };
}

async function search(query: string, page: number, type: MediaType): Promise<Paged<any>> {
  if (type !== 'music') return emptyPaged();
  const url = `${API}/search/songs?query=${encodeURIComponent(query)}&page=${page - 1}&limit=30`;
  const data = await fetchJson<any>(url);
  const songs = list<any>(data?.data?.results).map(toSong).filter((song) => song.id !== '');
  return { data: songs, isEnd: songs.length < 30, total: num(data?.data?.total, songs.length) };
}

async function getMediaSource(song: Song, quality: Quality): Promise<MediaSource | null> {
  const data = await fetchJson<any>(`${API}/songs/${encodeURIComponent(song.id)}`);
  const item = list<any>(data?.data)[0];
  const links = list<any>(item?.downloadUrl).filter((link) => str(link?.url) !== '');
  if (links.length === 0) return null;
  const high = quality === 'high' || quality === 'lossless';
  const wanted = high ? '320kbps' : '160kbps';
  const picked = links.find((link) => str(link?.quality) === wanted) ?? links[links.length - 1];
  return {
    url: str(picked.url),
    headers: { Referer: 'https://www.jiosaavn.com/' },
    quality: high ? 'high' : 'standard',
    bitrate: parseInt(str(picked.quality), 10) || 128,
  };
}

const plugin: Plugin = {
  platform: 'saavn',
  name: 'JioSaavn',
  supportedSearchType: ['music'],
  search,
  getMediaSource,
};

export default plugin;
