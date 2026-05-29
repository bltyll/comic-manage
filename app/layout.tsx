import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '图片理解',
  description: '使用 MiniMax MCP 进行图片理解',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="bg-white">{children}</body>
    </html>
  );
}
