import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/anek-latin/standard.css";
import "./globals.css";

const title = "ArthaGuard: see the risks in your portfolio";
const description = "Compare bank schemes, mutual funds and crypto after Indian tax and inflation. Educational analytics, no login.";

export const metadata: Metadata = {
  metadataBase: new URL("https://arthaguard.eknathalabs.com"),
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "ArthaGuard", locale: "en_IN", type: "website" },
};
export const viewport: Viewport = { themeColor: "#0f172a" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body><div className="screen flex min-h-dvh flex-col">
        {children}
      </div></body>
    </html>
  );
}
