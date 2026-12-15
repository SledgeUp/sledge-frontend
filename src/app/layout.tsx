import type { Metadata } from "next";
import localFont from "next/font/local";
import { rallyTagline } from "../lib/rally";
import { restoreTheme } from "../lib/theme";
import "./globals.css";
import "./shell.css";
import "./product.css";
import "./rally.css";
import "./account.css";

const sans = localFont({
  src: [
    { path: "./fonts/dm-sans-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/dm-sans-latin-800-normal.woff2", weight: "800" },
  ],
  variable: "--font-sans",
  display: "swap",
});
const display = localFont({ src: "./fonts/anton-latin-400-normal.woff2", variable: "--font-rally-display", display: "swap", preload: false });
const mono = localFont({ src: "./fonts/space-mono-latin-700-normal.woff2", variable: "--font-mono", display: "swap", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL("https://sledge.live"),
  title: "Sledge",
  applicationName: "Sledge",
  twitter: { card: "summary_large_image", site: "@Sledge_Live" },
  description: `${rallyTagline} Create a pool, back a side, or share a ticket with friends on Solana devnet.`,
  referrer: "no-referrer",
  robots:{index:false,follow:false},
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: restoreTheme }} /></head>
      <body>{children}</body>
    </html>
  );
}
