'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGet } from '@/lib/api';
import type { Platform, Rank, Song } from '@/core/model';
import RankCard from '@/components/RankCard';
import SongList from '@/components/SongList';

/** 按平台轮转取榜单，避免首页被单一来源占满 */
function interleaveRanks(ranks: Rank[], limit: number): Rank[] {
  const groups = new Map<Platform, Rank[]>();
  for (const rank of ranks) {
    const group = groups.get(rank.platform) ?? [];
    group.push(rank);
    groups.set(rank.platform, group);
  }
  const keys = Array.from(groups.keys());
  const out: Rank[] = [];
  for (let index = 0; out.length < limit; index += 1) {
    let added = false;
    for (const key of keys) {
      const group = groups.get(key)!;
      if (index < group.length && out.length < limit) {
        out.push(group[index]);
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}

/** 榜单名做中性化：去掉带上游品牌的前缀，只留内容名 */
function sanitizeRankTitle(title: string): string {
  return title
    .replace(/QQ音乐|QQ音樂|QQ|酷狗|网易云|米兔音乐|JioSaavn/gi, '')
    .replace(/^[·\s-]+|[·\s-]+$/g, '')
    .trim() || title;
}

export default function HomePage() {
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [hotSongs, setHotSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let disposed = false;

    /** 热歌：优先走能直接出音频的榜单，失败再退到备用来源 */
    async function loadHotSongs(): Promise<Song[]> {
      const sources = ['/api/rank/qqmp3/hot', '/api/rank/tencent/26'];
      for (const url of sources) {
        try {
          const data = await apiGet<{ data: Song[] }>(url);
          if (data.data.length > 0) return data.data.slice(0, 8);
        } catch {
          // 试下一个来源
        }
      }
      return [];
    }

    void Promise.allSettled([
      apiGet<{ data: Rank[] }>('/api/rank'),
      loadHotSongs(),
    ]).then(([rankResult, hotResult]) => {
      if (disposed) return;
      if (rankResult.status === 'fulfilled') {
        const seen = new Set<string>();
        const named = rankResult.value.data
          .map((rank) => ({ ...rank, title: sanitizeRankTitle(rank.title) }))
          // 不同来源常出现同名榜单（热歌榜/新歌榜），只保留先出现的那个
          .filter((rank) => {
            if (seen.has(rank.title)) return false;
            seen.add(rank.title);
            return true;
          });
        setRanks(interleaveRanks(named, 12));
      }
      if (hotResult.status === 'fulfilled') setHotSongs(hotResult.value);
      setLoading(false);
    });

    return () => { disposed = true; };
  }, []);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">风听音乐</h1>

      <section>
        <h2 className="section-title">热门歌曲</h2>
        {loading ? (
          <div className="skeleton h-72 rounded-[10px]" />
        ) : hotSongs.length === 0 ? (
          <div className="card flex flex-col items-start gap-3 text-body text-faint sm:flex-row sm:items-center sm:justify-between">
            <span>热门歌曲暂时加载失败，可以直接搜索想听的歌。</span>
            <Link href="/search" className="btn btn-primary shrink-0">去搜索</Link>
          </div>
        ) : (
          <SongList songs={hotSongs} />
        )}
      </section>

      <section id="ranks" className="scroll-mt-20">
        <h2 className="section-title">精选榜单</h2>
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => <div key={index} className="skeleton aspect-square rounded-[10px]" />)}
          </div>
        ) : ranks.length === 0 ? (
          <div className="card text-body text-faint">榜单暂时加载失败，稍后再试</div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {ranks.map((rank) => <RankCard key={`${rank.platform}:${rank.id}`} rank={rank} />)}
          </div>
        )}
      </section>
    </div>
  );
}
