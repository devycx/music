import type { Metadata } from 'next';
import './globals.css';
import Header from '@/components/Header';
import { PlayerProvider } from '@/components/PlayerProvider';
import PlayerBar from '@/components/PlayerBar';

export const metadata: Metadata = {
  title: '蓝山音乐 — 多源聚合在线听歌',
  description: '插件化多源音乐站：网易云、QQ音乐、酷狗、千千，一站搜索与播放。',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" className="dark">
      <body>
        <PlayerProvider>
          <Header />
          <main className="mx-auto min-h-[calc(100vh-9rem)] max-w-6xl px-4 pb-28 pt-8 sm:px-6">{children}</main>
          <PlayerBar />
          <footer className="border-t border-line/50 py-6 text-center text-xs text-faint">
            蓝山音乐 · 仅供学习研究 · 音源来自第三方公开接口，本站不存储不分发音频
          </footer>
        </PlayerProvider>
      </body>
    </html>
  );
}
