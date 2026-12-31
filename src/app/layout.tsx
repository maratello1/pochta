import type { Metadata, Viewport } from "next";
import { Unbounded, Golos_Text } from "next/font/google";
import { CartProvider } from "@/components/CartProvider";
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

const siteOrigin = (() => {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      // ignore invalid URL
    }
  }
  return "http://localhost:3000";
})();

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: "Почта Радости: студия печати и магазин подарков в Нальчике | ТРК Галерея",
  description:
    "Студия фотопечати на кружках, футболках, подушках, пазлах и дипломах на металле в Нальчике (ул. Кирова, 1Д, ТРК «Галерея», цокольный этаж). Аниме-магазин, K-pop мерч, блайндбоксы, подарки и доставка через ПВЗ Ozon.",
  openGraph: {
    title: "Почта Радости: студия печати и магазин подарков в Нальчике",
    description:
      "Кружки с фото от 30 минут, печать на текстиле за 1 день, металлические дипломы А5, рамки, аниме и K-pop подарки. ТРК «Галерея», -1 этаж, ежедневно 10:00–21:00.",
    locale: "ru_RU",
    type: "website",
  },
};

const localBusinessSchema = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  name: "Почта Радости",
  description:
    "Магазин подарков, аниме-атрибутики и студия печати на кружках, футболках, подушках, пазлах и сувенирах в Нальчике.",
  telephone: "+7-928-724-09-35",
  email: "pochta.radosti@mail.ru",
  address: {
    "@type": "PostalAddress",
    streetAddress: "ул. Кирова, 1Д, ТРК «Галерея», цокольный этаж (-1)",
    addressLocality: "Нальчик",
    addressRegion: "Кабардино-Балкарская Республика",
    postalCode: "360003",
    addressCountry: "RU",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: 43.476252,
    longitude: 43.573268,
  },
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
      ],
      opens: "10:00",
      closes: "21:00",
    },
  ],
  sameAs: [
    "https://t.me/pochtaradosti",
    "https://t.me/pochtaradosti_uslugi",
    "https://www.tiktok.com/@pochtaradosti",
    "https://www.youtube.com/@pochtaradosti",
    "https://vk.ru/pochtaradosti",
    "https://www.instagram.com/pochta_radosti/",
  ],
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
            __html: JSON.stringify(localBusinessSchema).replace(/</g, "\\u003c"),
          }}
        />
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
