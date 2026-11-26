'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

export default function Header() {
  const router = useRouter();
  const [keyword, setKeyword] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const query = keyword.trim();
    if (query !== '') router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-page/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-lg font-bold text-accent ring-1 ring-accent/40">蓝</span>
          <span className="hidden text-lg font-semibold tracking-wide sm:block">蓝山<span className="text-accent">音乐</span></span>
        </Link>
        <nav className="hidden items-center gap-1 text-sm text-muted md:flex">
          <Link href="/" className="rounded-lg px-3 py-1.5 transition-colors hover:bg-hover hover:text-content">首页</Link>
          <Link href="/#ranks" className="rounded-lg px-3 py-1.5 transition-colors hover:bg-hover hover:text-content">榜单</Link>
        </nav>
        <form onSubmit={submit} className="ml-auto flex w-full max-w-md items-center gap-2">
          <div className="relative flex-1">
            <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
            </svg>
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜索歌曲、专辑、歌手…" aria-label="搜索" className="input pl-9" />
          </div>
          <button type="submit" className="btn btn-primary shrink-0">搜索</button>
        </form>
      </div>
    </header>
  );
}
