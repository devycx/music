'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

type NavItem = { href: string; label: string; match: (path: string) => boolean; icon: 'home' | 'search' | 'chart' };

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: '首页', match: (p) => p === '/', icon: 'home' },
  { href: '/search', label: '搜索', match: (p) => p.startsWith('/search'), icon: 'search' },
  { href: '/#ranks', label: '榜单', match: (p) => p.startsWith('/rank'), icon: 'chart' },
];

function NavIcon({ name, className }: { name: NavItem['icon']; className?: string }) {
  const common = { viewBox: '0 0 24 24', className, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (name === 'home') return <svg {...common}><path d="M3.5 10.5 12 3.5l8.5 7" /><path d="M5.5 9.5V20h13V9.5" /></svg>;
  if (name === 'search') return <svg {...common}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-3.5-3.5" /></svg>;
  return <svg {...common}><path d="M5 20v-9M12 20V4M19 20v-5" /></svg>;
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <circle cx="7.5" cy="17" r="2.4" fill="currentColor" stroke="none" />
        <circle cx="16.5" cy="15" r="2.4" fill="currentColor" stroke="none" />
        <path d="M9.9 17V5.8l9-1.8V15" />
      </svg>
      <span className="text-[17px] font-bold tracking-tight">蓝山音乐</span>
    </span>
  );
}

function isActive(item: NavItem, pathname: string): boolean {
  return item.match(pathname);
}

/** 桌面端侧栏：导航 + 搜索入口，当前项 accent 高亮 */
export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [keyword, setKeyword] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const query = keyword.trim();
    if (query !== '') router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line/60 bg-card px-4 py-5 lg:flex">
      <Link href="/" className="px-2" aria-label="蓝山音乐 首页">
        <Wordmark />
      </Link>

      <form onSubmit={submit} className="mt-4" role="search">
        <div className="relative">
          <NavIcon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索"
            aria-label="搜索"
            className="input min-w-0 bg-hover pl-9"
          />
        </div>
      </form>

      <nav className="mt-4 flex flex-col gap-1" aria-label="主导航">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item, pathname) ? 'page' : undefined}
            className={`flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium transition-colors duration-150 ${isActive(item, pathname) ? 'text-accent' : 'text-content hover:bg-hover'}`}
          >
            <NavIcon name={item.icon} className="h-[22px] w-[22px]" />
            {item.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}

/** 移动端顶栏：品牌 + 搜索入口，保证首页空态时也能直接搜歌 */
export function MobileTopBar() {
  const router = useRouter();
  const [keyword, setKeyword] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const query = keyword.trim();
    if (query !== '') router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  return (
    <div className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-line/60 bg-card/85 px-4 backdrop-blur-xl lg:hidden">
      <Link href="/" aria-label="蓝山音乐 首页" className="shrink-0">
        <Wordmark />
      </Link>
      <form onSubmit={submit} role="search" className="min-w-0 flex-1">
        <div className="relative">
          <NavIcon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索歌曲、歌手"
            aria-label="搜索关键词"
            className="input min-w-0 bg-hover pl-9"
          />
        </div>
      </form>
    </div>
  );
}

/** 移动端底部 tab bar */
export function TabBar() {
  const pathname = usePathname();

  return (
    <nav aria-label="主导航" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-3 border-t border-line/60 bg-card/92 backdrop-blur-xl lg:hidden">
      {NAV_ITEMS.map((item) => {
        const active = isActive(item, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 transition-colors duration-150 ${active ? 'text-accent' : 'text-faint'}`}
          >
            <NavIcon name={item.icon} className="h-[22px] w-[22px]" />
            <span className="text-meta font-medium">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
