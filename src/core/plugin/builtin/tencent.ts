// QQ 音乐插件：search_for_qq_cp + musicu.fcg（无签名），vkey 直链。
import { fetchJson } from '../../fetcher';
import { cleanText, list, num, str, uniqueArtists } from '../../normalize';
import { decodeBase64Utf8 } from '../../normalize';
import { emptyPaged } from '../../model';
import type { LyricSource, MediaSource, MediaType, Paged, Playlist, Quality, Rank, Song } from '../../model';
import type { Plugin } from '../types';

const C = 'https://c.y.qq.com';
const U = 'https://u.y.qq.com/cgi-bin/musicu.fcg';
const HEADERS = { Referer: 'https://y.qq.com/' };

/** 上游 frontPicUrl 是 http://，https 站点在移动端浏览器会被当混合内容拦掉，统一升级 */
function httpsCover(url: string): string | undefined {
  const fixed = url.replace(/^http:\/\//i, 'https://').replace(/^\/\//, 'https://');
  return fixed.startsWith('https://') ? fixed : undefined;
}

async function musicu(module: string, method: string, param: Record<string, unknown>): Promise<any> {
  const body = JSON.stringify({ comm: { ct: 24, cv: 0 }, req_1: { module, method, param } });
  const data = await fetchJson<any>(U, { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body });
  const req = data?.req_1;
  if (req === undefined || (req.code !== undefined && req.code !== 0)) throw new Error('musicu failed');
  return req.data ?? {};
}

function toSong(raw: any): Song {
  const payplay = num(raw?.pay?.payplay ?? raw?.payplay, 0);
  const mid = str(raw?.albummid ?? raw?.album?.mid);
  return {
    id: str(raw?.songmid ?? raw?.mid),
    platform: 'tencent',
    title: cleanText(raw?.songname ?? raw?.name ?? raw?.title),
    artist: uniqueArtists(raw?.singer ?? raw?.singer_list).join(' / '),
    album: cleanText(raw?.albumname ?? raw?.album?.name) || undefined,
    artwork: mid === '' ? undefined : `https://y.gtimg.cn/music/photo_new/T002R300x300M000${mid}.jpg`,
    duration: num(raw?.interval ?? raw?.duration),
    vip: payplay !== 0,
  };
}

async function search(query: string, page: number, type: MediaType): Promise<Paged<any>> {
  if (type !== 'music') return emptyPaged();
  const url = `${C}/soso/fcgi-bin/search_for_qq_cp?format=json&w=${encodeURIComponent(query)}&p=${page}&n=30&g_tk=5381&uin=0`;
  const data = await fetchJson<any>(url, { headers: { ...HEADERS, Referer: 'https://m.y.qq.com/' } });
  const songs = list<any>(data?.data?.song?.list).map(toSong);
  return { data: songs, isEnd: songs.length < 30, total: num(data?.data?.song?.totalnum, songs.length) };
}

async function getMediaSource(song: Song, quality: Quality): Promise<MediaSource | null> {
  const guid = String(Math.floor(Math.random() * 1000000000));
  const filename = quality === 'high' ? `M800${song.id}.mp3` : `M500${song.id}.mp3`;
  const data = await musicu('vkey.GetVkeyServer', 'CgiGetVkey', {
    guid, songmid: [song.id], songtype: [0], uin: '0', loginflag: 1, platform: '20',
    filename: [filename],
  });
  const info = list<any>(data?.midurlinfo)[0];
  const purl = str(info?.purl);
  if (purl === '') return null;
  // 上游返回的 sip 常为 http；统一走 https CDN，代理白名单也只放这几个域名
  const sip = 'https://dl.stream.qqmusic.qq.com/';
  return {
    url: sip + purl,
    quality: str(info?.filename).startsWith('M800') ? 'high' : quality,
    headers: { Referer: 'https://y.qq.com/' },
    bitrate: quality === 'high' ? 320 : 128,
  };
}

async function getLyric(song: Song): Promise<LyricSource | null> {
  const data = await fetchJson<any>(`${C}/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=${encodeURIComponent(song.id)}&format=json&nobase64=1`, {
    headers: { ...HEADERS, Referer: 'https://y.qq.com/portal/player.html' },
  });
  const rawLrc = str(data?.lyric);
  if (rawLrc === '') return null;
  return { rawLrc: decodeBase64Utf8(rawLrc), translation: str(data?.trans) ? decodeBase64Utf8(str(data?.trans)) : undefined };
}

async function getPlaylistInfo(target: Playlist, page: number) {
  const url = `${C}/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid=${encodeURIComponent(target.id)}&format=json`;
  const data = await fetchJson<any>(url, { headers: HEADERS });
  const item = list<any>(data?.cdlist)[0];
  if (item === undefined) return { playlist: undefined, music: emptyPaged<Song>() };
  const all = list<any>(item?.songlist).map(toSong);
  const total = num(item?.songnum, all.length);
  return {
    playlist: { ...target, title: cleanText(item?.dissname), creator: cleanText(item?.nickname) || undefined, cover: str(item?.logo) || undefined, count: total },
    music: { data: all.slice((page - 1) * 50, page * 50), isEnd: page * 50 >= total, total },
  };
}

async function getTopLists(): Promise<Rank[]> {
  const data = await musicu('musicToplist.ToplistInfoServer', 'GetAll', {});
  const out: Rank[] = [];
  for (const group of list<any>(data?.group)) {
    for (const top of list<any>(group?.toplist)) {
      out.push({
        id: str(top?.topId), platform: 'tencent', title: cleanText(top?.title),
        cover: httpsCover(str(top?.frontPicUrl)), updateAt: cleanText(top?.updateTime) || undefined,
      });
    }
  }
  return out;
}

async function getTopListDetail(rank: Rank, page: number): Promise<Paged<Song>> {
  const data = await musicu('musicToplist.ToplistInfoServer', 'GetDetail', { topId: Number(rank.id), offset: (page - 1) * 50, num: 50 });
  const songs = list<any>(data?.songInfoList).map(toSong);
  return { data: songs, isEnd: songs.length < 50, total: num(data?.total) };
}

const plugin: Plugin = {
  platform: 'tencent',
  name: 'QQ音乐',
  supportedSearchType: ['music'],
  search,
  getMediaSource,
  getLyric,
  getPlaylistInfo,
  getTopLists,
  getTopListDetail,
};

export default plugin;
