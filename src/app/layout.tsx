import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Book my Service", template: "%s · Book my Service" },
  description: "Find salons and spas near you and book a slot in under a minute.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="text-base font-bold tracking-tight">
              Book my <span className="text-accent">Service</span>
            </Link>
            <nav className="flex items-center gap-4 text-sm">
              <Link href="/manage" className="text-muted hover:text-ink">
                Manage booking
              </Link>
              <Link href="/portal" className="text-muted hover:text-ink">
                Salon login
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line py-6 text-center text-xs text-muted">
          Book my Service · Pay at the salon · Cancel or reschedule up to 2 hours before
        </footer>
      </body>
    </html>
  );
}
