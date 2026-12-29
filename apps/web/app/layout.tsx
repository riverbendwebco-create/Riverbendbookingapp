import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";

const body = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: { default: "Rivbend: online booking for local businesses", template: "%s | Rivbend" },
  description: "Online booking for barbershops, salons, detailers and studios. $25 a month, for your whole team.",
  appleWebApp: { capable: true, title: "Rivbend", statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#02142a" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection(); // Every page needs a fresh security nonce, so none are prebuilt.
  return (
    <html lang="en" className={body.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
