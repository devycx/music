import type { Metadata } from 'next';
import './globals.css';
import Sidebar, { MobileTopBar, TabBar } from '@/components/Nav';
import { PlayerProvider } from '@/components/PlayerProvider';
import PlayerBar from '@/components/PlayerBar';

export const metadata: Metadata = {
  title: '风听音乐 — 多源聚合在线听歌',
  description: '插件化多源音乐站：网易云、QQ音乐、酷狗、千千、JioSaavn、米兔音乐，一站搜索与播放。',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <PlayerProvider>
          <Sidebar />
          <MobileTopBar />
          <div className="lg:pl-60">
            <main className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-44 pt-3 sm:px-6 lg:px-10 lg:pt-8">
              {children}
            </main>
          </div>
          <PlayerBar />
          <TabBar />
        </PlayerProvider>
      </body>
    </html>
  );
}
