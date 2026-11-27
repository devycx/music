'use client';

import Link from 'next/link';
import { PLATFORM_LABELS, type Rank } from '@/core/model';

/** 榜单入口：封面主导的白底卡片，hover 轻投影 */
export default function RankCard({ rank }: { rank: Rank }) {
  return (
    <Link
      href={`/rank/${rank.platform}/${encodeURIComponent(rank.id)}`}
      className="group block rounded-[10px] border border-line/50 bg-card p-3 shadow-card transition-shadow duration-200 hover:shadow-card-hover"
    >
      {rank.cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={rank.cover} alt="" className="aspect-square w-full rounded-lg object-cover" loading="lazy" />
      ) : (
        <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-hover text-faint">
          <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <circle cx="7.5" cy="17" r="2.4" fill="currentColor" stroke="none" />
            <circle cx="16.5" cy="15" r="2.4" fill="currentColor" stroke="none" />
            <path d="M9.9 17V5.8l9-1.8V15" />
          </svg>
        </div>
      )}
      <div className="mt-2.5 truncate text-[15px] font-medium" title={rank.title}>{rank.title}</div>
      <div className="mt-0.5 truncate text-meta text-faint">
        {PLATFORM_LABELS[rank.platform]}
        {rank.updateAt ? ` · ${rank.updateAt}` : ''}
      </div>
    </Link>
  );
}
