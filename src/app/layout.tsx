import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "동국공지 - Dongguk Notice Scraper",
  description: "실시간으로 확인하는 동국대학교 공지사항",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>
        {children}
      </body>
    </html>
  );
}
