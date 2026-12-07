import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "./shell.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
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
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
