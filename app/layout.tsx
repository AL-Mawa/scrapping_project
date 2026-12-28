import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";

import "@/styles.css";

const siteUrl = process.env["APP_BASE_URL"]?.replace(/\/$/, "") || "https://leadmarket.in";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "LeadMarket — Business databases for better decisions",
  description:
    "Explore curated B2B business database listings by industry, location, and price. Preview samples and download instantly.",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "32x32" },
    ],
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
  openGraph: {
    title: "LeadMarket — Business databases for better decisions",
    description:
      "Explore curated B2B business database listings by industry, location, and price. Preview samples and download instantly.",
    type: "website",
    images: [{ url: "/images/leadmarket-banner.png", width: 1200, height: 630, alt: "LeadMarket" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "LeadMarket — Business databases for better decisions",
    description:
      "Explore curated B2B business database listings by industry, location, and price.",
    images: ["/images/leadmarket-banner.png"],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
