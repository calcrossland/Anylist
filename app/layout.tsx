import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { Providers } from "./providers";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["400", "600"], // Reduced from 5 weights to 2 for faster FCP
  display: "swap", // Show fallback font immediately, swap when loaded
});

export const metadata: Metadata = {
  title: "Makelist - Convert Tracklists to Spotify Playlists",
  description: "Convert any website tracklist to a Spotify playlist instantly. Paste a URL, get a playlist.",
  metadataBase: new URL('https://www.makelist.co'),
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/favicon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: "makelist.co",
    description: "Convert any website tracklist to a Spotify playlist instantly",
    url: "https://www.makelist.co",
    siteName: "makelist.co",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "makelist.co",
    description: "Convert any website tracklist to a Spotify playlist instantly",
  },
  alternates: {
    types: {
      'application/rss+xml': '/rss.xml',
    },
  },
};

// JSON-LD structured data for bots and search engines
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "@id": "https://www.makelist.co/#application",
      "name": "makelist.co",
      "url": "https://www.makelist.co",
      "description": "Convert any website tracklist to a Spotify playlist instantly. Paste a URL, get a playlist.",
      "applicationCategory": "MusicApplication",
      "operatingSystem": "Web",
      "browserRequirements": "Requires JavaScript. Works in all modern browsers.",
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "GBP"
      },
      "featureList": [
        "AI-powered tracklist extraction",
        "Works with any website",
        "Spotify playlist creation",
        "No account required",
        "Supports NTS Radio, Mixcloud, SoundCloud, and more"
      ]
    },
    {
      "@type": "WebSite",
      "@id": "https://www.makelist.co/#website",
      "url": "https://www.makelist.co",
      "name": "makelist.co",
      "description": "Convert any website tracklist to a Spotify playlist instantly"
    },
    {
      "@type": "Organization",
      "@id": "https://www.makelist.co/#organization",
      "name": "makelist.co",
      "url": "https://www.makelist.co"
    }
  ]
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className={`${spaceGrotesk.variable} antialiased`} suppressHydrationWarning>
        <Providers>{children}</Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
