import type { Metadata } from "next";
import localFont from "next/font/local";
import { rallyTagline } from "../lib/rally";
import { restoreTheme } from "../lib/theme";
import "./globals.css";
import "./shell.css";
import "./product.css";

import "./account.css";
import "./photo-finish.css";

const sans = localFont({
  src: [
    { path: "./fonts/dm-sans-latin-500-normal.woff2", weight: "400 599" },
    { path: "./fonts/dm-sans-latin-800-normal.woff2", weight: "600 900" },
  ],
  variable: "--font-sans",
  display: "swap",
});
const display = localFont({
  src: "./fonts/anton-latin-400-normal.woff2",
  variable: "--font-race",
  display: "swap",
});
const mono = localFont({
  src: "./fonts/space-mono-latin-700-normal.woff2",
  variable: "--font-mono",
  display: "swap",
});
export const metadata: Metadata = {
  metadataBase: new URL("https://sledge.live"),
  title: "Sledge",
  applicationName: "Sledge",
  twitter: { card: "summary_large_image", site: "@Sledge_Live" },
  description: `${rallyTagline} Create a pool, back a side, or share a ticket with friends on Solana devnet.`,
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${display.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
