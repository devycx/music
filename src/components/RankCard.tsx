'use client';

import Link from 'next/link';
import { PLATFORM_LABELS, type Rank } from '@/core/model';

export default function RankCard({ rank }: { rank: Rank }) {
  return (
    <Link href={`/rank/${rank.platform}/${encodeURIComponent(rank.id)}`} className="card group flex items-center gap-3 transition-colors hover:border-accent/50 hover:bg-hover">
      {rank.cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={rank.cover} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
      ) : (
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-hover text-xl text-faint">♫</div>
      )}
      <div className="min-w-0">
        <div className="truncate text-sm font-medium group-hover:text-accent" title={rank.title}>{rank.title}</div>
        <div className="mt-1 truncate text-xs text-faint">{PLATFORM_LABELS[rank.platform]}{rank.updateAt ? ` · ${rank.updateAt}` : ''}</div>
      </div>
    </Link>
  );
}
