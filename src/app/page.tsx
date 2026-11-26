'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGet } from '@/lib/api';
import { PLATFORM_LABELS, PLATFORMS, type Platform, type Rank, type Song } from '@/core/model';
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
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-2xl border border-line/60 bg-card px-6 py-10 sm:px-10 sm:py-14">
        <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
        <h1 className="relative text-3xl font-bold tracking-tight sm:text-4xl">
          听点<span className="text-accent">好音乐</span>
        </h1>
        <p className="relative mt-3 max-w-xl text-sm leading-7 text-muted">
          蓝山音乐聚合网易云、QQ音乐、酷狗、千千四大平台。搜索、榜单、歌单，一站搞定。
          音源来自第三方公开接口，仅供学习研究。
        </p>
        <div className="relative mt-5 flex flex-wrap gap-2">
          {PLATFORMS.map((platform) => (
            <span key={platform} className="chip">{PLATFORM_LABELS[platform]}</span>
          ))}
        </div>
      </section>

      <section>
        <div className="section-title">热门歌曲</div>
        {loading ? (
          <div className="h-64 animate-pulse rounded-xl bg-card" />
        ) : (
          <SongList songs={hotSongs} />
        )}
      </section>

      <section id="ranks">
        <div className="section-title">精选榜单</div>
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => <div key={index} className="h-20 animate-pulse rounded-xl bg-card" />)}
          </div>
        ) : ranks.length === 0 ? (
          <div className="card text-sm text-faint">榜单暂时加载失败，稍后再试</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ranks.map((rank) => <RankCard key={`${rank.platform}:${rank.id}`} rank={rank} />)}
          </div>
        )}
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium">想听别的？</div>
          <div className="mt-1 text-xs text-muted">四平台聚合搜索，找不到还能自动换源</div>
        </div>
        <Link href="/search?q=周杰伦" className="btn btn-primary">去搜索</Link>
      </section>
    </div>
  );
}
