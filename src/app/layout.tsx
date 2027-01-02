import type { Metadata, Viewport } from "next";
import { Unbounded, Golos_Text } from "next/font/google";
import { CartProvider } from "@/components/CartProvider";
import { withBasePath } from "@/lib/asset-path";
import {
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_NAME,
  DEFAULT_SITE_TITLE,
  buildLocalBusinessJsonLd,
  buildWebSiteJsonLd,
  canonicalUrl,
  getSiteOrigin,
  resolveOgImageUrl,
  safeJsonLd,
} from "@/lib/seo";
import "./globals.css";

const unbounded = Unbounded({
  variable: "--font-unbounded",
  subsets: ["cyrillic", "latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});

const golosText = Golos_Text({
  variable: "--font-golos-text",
  subsets: ["cyrillic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#FAF7F2",
};

const defaultOgImage = resolveOgImageUrl(DEFAULT_OG_IMAGE_PATH);

export const metadata: Metadata = {
  metadataBase: new URL(getSiteOrigin()),
  title: DEFAULT_SITE_TITLE,
  description: DEFAULT_SITE_DESCRIPTION,
  applicationName: DEFAULT_SITE_NAME,
  alternates: {
    canonical: canonicalUrl("/"),
  },
  icons: {
    icon: [
      {
        url: withBasePath("/favicon.ico"),
        sizes: "48x48",
        type: "image/x-icon",
      },
      {
        url: withBasePath("/icons/icon-192.png"),
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: withBasePath("/icons/icon-512.png"),
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: withBasePath("/icons/apple-touch-icon.png"),
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    title: DEFAULT_SITE_NAME,
    statusBarStyle: "default",
  },
  openGraph: {
    title: "Почта Радости: студия печати и магазин подарков в Нальчике",
    description:
      "Кружки с фото от 30 минут, печать на текстиле за 1 день, металлические дипломы А5, рамки, аниме и K-pop подарки. ТРК «Галерея», -1 этаж, ежедневно 10:00–21:00.",
    url: canonicalUrl("/"),
    siteName: DEFAULT_SITE_NAME,
    locale: "ru_RU",
    type: "website",
    ...(defaultOgImage
      ? {
          images: [
            {
              url: defaultOgImage,
              alt: "Почта Радости — студия печати и магазин подарков в Нальчике",
            },
          ],
        }
      : {}),
  },
  twitter: {
    card: "summary_large_image",
    title: "Почта Радости: студия печати и магазин подарков в Нальчике",
    description:
      "Кружки с фото от 30 минут, печать на текстиле за 1 день, металлические дипломы А5, рамки, аниме и K-pop подарки. ТРК «Галерея», -1 этаж.",
    ...(defaultOgImage ? { images: [defaultOgImage] } : {}),
  },
};

const rootStructuredData = {
  "@context": "https://schema.org",
  "@graph": [buildLocalBusinessJsonLd(), buildWebSiteJsonLd()],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ru"
      className={`${unbounded.variable} ${golosText.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#FAF7F2] text-[#0F172A]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: safeJsonLd(rootStructuredData),
          }}
        />
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
