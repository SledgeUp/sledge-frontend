import type { Metadata } from "next";
import { Inter, Bricolage_Grotesque } from "next/font/google";
import { restoreTheme } from "../lib/theme";
import "./globals.css";
import "./shell.css";
import "./product.css";
import "./directions.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" });
export const metadata: Metadata = {
  title: "Sledge",
  description: "Create prediction pools with friends, back a side, and settle on Solana.",
  referrer: "no-referrer",
  robots:{index:false,follow:false},
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable + " " + display.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: restoreTheme }} /></head>
      <body>{children}</body>
    </html>
  );
}
