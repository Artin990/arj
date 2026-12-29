import type { Metadata, Viewport } from 'next';
import 'vazirmatn/Vazirmatn-font-face.css';
import './globals.css';
import { AppShell } from '@/components/AppShell';

export const metadata: Metadata = {
  title: 'ارج',
  description: 'موتور درآمدزایی، مدیریت باشگاه حامیان و کنترل دسترسی محتوای ویژه',
  icons: {
    icon: '/images/arj-logo.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0d1626' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <script src="https://developer.eitaa.com/eitaa-web-app.js" />
      </head>
      <body className="antialiased arj-surface">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
