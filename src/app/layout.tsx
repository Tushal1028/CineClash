import type { Metadata, Viewport } from 'next';
// Bundled with the app (no runtime fetch from Google Fonts), so the typography is identical offline and in production.
import '@fontsource-variable/fredoka';
import './globals.css';

export const metadata: Metadata = {
  title: 'CineClash — the movie guessing party game',
  description: 'Hint it, draw it, tell it. Guess the movie with your friends!',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
