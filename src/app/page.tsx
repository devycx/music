'use client';

import { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';
import { type Platform, type Rank, type Song } from '@/core/model';
import RankCard from '@/components/RankCard';
import SongList from '@/components/SongList';

/** 按平台轮转取榜单，避免首页被单一平台占满 */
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

export default function HomePage() {
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [hotSongs, setHotSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let disposed = false;
    Promise.all([
      apiGet<{ data: Rank[] }>('/api/rank'),
      apiGet<{ data: Song[] }>('/api/rank/netease/19723756'),
    ])
      .then(([rankData, hotData]) => {
        if (disposed) return;
        setRanks(interleaveRanks(rankData.data, 12));
        setHotSongs(hotData.data.slice(0, 8));
      })
      .catch(() => { /* 上游不可用时保留空态 */ })
      .finally(() => { if (!disposed) setLoading(false); });
    return () => { disposed = true; };
  }, []);

  return (
    <div className="space-y-12">
      <h1 className="sr-only">蓝山音乐</h1>

      <section>
        <h2 className="section-title">热门歌曲</h2>
        {loading ? (
          <div className="skeleton h-72 rounded-[10px]" />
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
