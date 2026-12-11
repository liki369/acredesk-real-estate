import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const newsreaderEditorial = Newsreader({
  variable: "--font-editorial-serif",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

import { ThemeProvider } from "@/components/ThemeProvider";
import { Footer } from "@/components/Footer";
import { MobileBottomNav } from "@/components/MobileBottomNav";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://acredesk-real-estate.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "AcreDesk | Every plot and property, held on one desk.",
  description:
    "Discover houses, villas, plots, agricultural land, and commercial properties for sale across India on AcreDesk.",
  openGraph: {
    type: "website",
    siteName: "AcreDesk",
    title: "AcreDesk | Every plot and property, held on one desk.",
    description:
      "Discover houses, villas, plots, agricultural land, and commercial properties for sale across India on AcreDesk.",
    url: SITE_URL,
  },
  verification: {
    google: "S4lnSgm0YC2DfvjCCynVsmStKseLdByEwMhDPte0pK0",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${newsreaderEditorial.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider defaultTheme="light">
          {children}
          <Footer />
          <MobileBottomNav />
        </ThemeProvider>
      </body>
    </html>
  );
}
