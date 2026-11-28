/**
 * 米兔音乐（qqmp3.vip）插件 —— 站点主力音源。
 *
 * 实测要点（2026-11-28）：
 *  - 上游只有 3 个端点：songs.php（列表/搜索）、kw.php（解析音频+歌词）、downtongji.php（统计，不用）
 *  - www 域强制校验 `Referer` 含 qqmp3.vip，缺失返回 403「非法访问」；bb 域不校验但列表 pic 为空
 *  - kw.php 的 level 参数形同虚设：hires/lossless/exhigh/higher 返回同一个 128k mp3，
 *    standard 只给约 10 秒片段 —— 因此一律锁 exhigh
 *  - 音频直链是酷我 CDN，无 Referer 校验、支持 Range，可以由浏览器直连（不走 Worker 转发）
 *  - 直链路径里的十六进制段是「生成时刻」，每次请求刷新，缓存必须很短
 *  - songs.php 的 page 参数无效，恒定返回前 50 条 —— 不要做服务端分页
 *  - 搜索存在整词黑名单（"周杰伦" → 400 搜索关键词不合法），但与其它字组合即可绕过
 */
import { fetchJson, probeAudioBytes } from '../../fetcher';
import { cleanText, list, num, str } from '../../normalize';
import { emptyPaged } from '../../model';
import type { LyricSource, MediaSource, MediaType, Paged, Quality, Rank, Song } from '../../model';
import type { Plugin } from '../types';

// 证书链是私有 CA（YR2 → Root YR），Cloudflare 出站 https 会 525；
// 该站 80 端口可直连且不跳转，因此走明文 http（fetcher 内对该域单独放行）。
const PRIMARY = 'http://www.qqmp3.vip';
const BACKUP = 'http://bb.qqmp3.vip';
const REFERER = 'https://www.qqmp3.vip/';
/** 实测唯一有完整音轨的档位 */
const LEVEL = 'exhigh';

/** 上游不提供榜单封面，用本地设计的封面，保证每张卡片都有图可渲染 */
const RANKS: Rank[] = [
  { id: 'hot', platform: 'qqmp3', title: '热歌榜', cover: '/covers/hot.svg' },
  { id: 'new', platform: 'qqmp3', title: '新歌榜', cover: '/covers/new.svg' },
  { id: 'rand', platform: 'qqmp3', title: '随机推荐', cover: '/covers/random.svg' },
];

/** 歌词随解析响应一起返回，顺手缓存，避免再打一次签名请求 */
const lrcCache = new Map<string, { text: string; at: number }>();
const LRC_TTL = 10 * 60_000;

/** 解析结果缓存：签名约 5 分钟有效，短缓存足以覆盖换源时的重复解析 */
const resolveCache = new Map<string, { url: string; at: number }>();
const RESOLVE_TTL = 60_000;

async function get(path: string): Promise<any> {
  try {
    return await fetchJson<any>(PRIMARY + path, { headers: { Referer: REFERER }, timeoutMs: 8000 });
  } catch {
    return await fetchJson<any>(BACKUP + path, { timeoutMs: 8000 });
  }
}

function toSong(raw: any): Song {
  return {
    id: str(raw?.rid),
    platform: 'qqmp3',
    title: cleanText(raw?.name),
    artist: cleanText(raw?.artist) || '未知歌手',
    artwork: str(raw?.pic) || undefined,
    duration: 0,
  };
}

function rememberLrc(id: string, raw: unknown): void {
  const text = str(raw);
  if (text.trim() !== '' && !text.includes('失败')) lrcCache.set(id, { text, at: Date.now() });
}

async function querySongs(keyword: string): Promise<{ code: number; songs: any[] }> {
  const data = await get(`/api/songs.php?type=search&keyword=${encodeURIComponent(keyword)}`);
  return { code: num(data?.code), songs: list<any>(data?.data) };
}

async function search(query: string, _page: number, type: MediaType): Promise<Paged<any>> {
  if (type !== 'music') return emptyPaged();
  const trimmed = query.trim();
  // 第一次用原词；命中黑名单（400）或空结果时换写法再试，实测「插空格」与「加后缀」都能绕开
  const attempts = [
    trimmed,
    trimmed.split('').filter((ch) => ch.trim() !== '').join(' '),
    `${trimmed} 官方`,
  ];
  for (const attempt of attempts) {
    if (attempt === '') continue;
    const { code, songs } = await querySongs(attempt);
    if (code === 200 && songs.length > 0) {
      const data = songs.map(toSong).filter((song) => song.id !== '');
      return { data, isEnd: true, total: data.length };
    }
  }
  return emptyPaged();
}

async function resolve(id: string): Promise<{ url: string; lrc: string }> {
  const hit = resolveCache.get(id);
  if (hit !== undefined && Date.now() - hit.at < RESOLVE_TTL) return { url: hit.url, lrc: '' };
  const data = await get(`/api/kw.php?rid=${encodeURIComponent(id)}&type=json&level=${LEVEL}&lrc=true`);
  const item = data?.data ?? {};
  const url = str(item?.url);
  rememberLrc(id, item?.lrc);
  if (url !== '') resolveCache.set(id, { url, at: Date.now() });
  return { url, lrc: str(item?.lrc) };
}

/** 小于此体积的一律视为试听片段（实测残片固定 76 KB / 约 5 秒） */
const PREVIEW_BYTES = 300 * 1024;
/** 已知的试听片段文件名：上游把无版权曲目统一指向同一个文件 */
const PREVIEW_URL_PATTERN = /\/212477113\.aac$/;

async function getMediaSource(song: Song, quality: Quality): Promise<MediaSource | null> {
  const { url } = await resolve(song.id);
  if (url === '') return null;
  // 上游对部分曲目只给试听片段，直接返回会让用户听到 5 秒就断，不如交给换源
  if (PREVIEW_URL_PATTERN.test(url)) return null;
  const bytes = await probeAudioBytes(url);
  if (bytes > 0 && bytes < PREVIEW_BYTES) return null;
  // 不返回 headers：酷我 CDN 可被 <audio> 直连，省掉 Worker 转发与流量
  return { url, quality, bitrate: 128 };
}

async function getLyric(song: Song): Promise<LyricSource | null> {
  const hit = lrcCache.get(song.id);
  if (hit !== undefined && Date.now() - hit.at < LRC_TTL) return { rawLrc: hit.text };
  const { lrc } = await resolve(song.id);
  if (lrc.trim() === '' || lrc.includes('失败')) return null;
  return { rawLrc: lrc };
}

async function getTopLists(): Promise<Rank[]> {
  return RANKS;
}

async function getTopListDetail(rank: Rank, _page: number): Promise<Paged<Song>> {
  const id = RANKS.some((item) => item.id === rank.id) ? rank.id : 'hot';
  const suffix = id === 'hot' ? '' : `?type=${id}`;
  const data = await get(`/api/songs.php${suffix}`);
  const songs = list<any>(data?.data).map(toSong).filter((song) => song.id !== '');
  return { data: songs, isEnd: true, total: songs.length };
}

const plugin: Plugin = {
  platform: 'qqmp3',
  name: '米兔音乐',
  supportedSearchType: ['music'],
  cacheControl: 'no-cache',
  search,
  getMediaSource,
  getLyric,
  getTopLists,
  getTopListDetail,
};

export default plugin;
