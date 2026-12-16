import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Space_Grotesk } from "next/font/google";
import { rallyTagline } from "../lib/rally";
import { restoreTheme } from "../lib/theme";
import "./globals.css";
import "./shell.css";
import "./product.css";
import "./mono.css";
import "./account.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono", display: "swap" });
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
    <html lang="en" className={`${inter.variable} ${display.variable} ${mono.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: restoreTheme }} /></head>
      <body>{children}</body>
    </html>
  );
}
