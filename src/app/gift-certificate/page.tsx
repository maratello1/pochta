import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { GiftCertificateStudio } from "@/components/GiftCertificateStudio";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";
import {
  DEFAULT_OG_IMAGE_PATH,
  buildBreadcrumbListJsonLd,
  buildFaqPageJsonLd,
  buildPageMetadata,
  safeJsonLd,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Подарочный сертификат — Почта Радости (Нальчик)",
  description:
    "Интерактивный конструктор подарочного сертификата «Почта Радости»: выберите номинал от 500 до 5 000 ₽, оформление открытки, напишите пожелание и скачайте PNG.",
  path: "/gift-certificate",
  image: DEFAULT_OG_IMAGE_PATH,
  imageAlt: "Подарочный сертификат студии «Почта Радости» в Нальчике",
});

/**
 * Standalone Gift Certificate Studio page (/gift-certificate) with 4 card themes,
 * PNG export, greeting text copy, and cart checkout integration.
 */
export default async function GiftCertificatePage() {
  const db = await readStoreDb();

  const certificateGraph = {
    "@context": "https://schema.org",
    "@graph": [
      buildBreadcrumbListJsonLd([
        { name: "Главная", path: "/" },
        { name: "Подарочный сертификат", path: "/gift-certificate" },
      ]),
      buildFaqPageJsonLd([
        {
          question: "Сколько действует подарочный сертификат «Почта Радости»?",
          answer:
            "Сертификат действует 6 месяцев с даты оформления на любые готовые подарки в зале ТРК «Галерея» (-1 этаж) и услуги фотопечати на заказ.",
        },
        {
          question: "Какой номинал можно выбрать?",
          answer:
            "Доступны номиналы от 500 до 5 000 ₽ с возможностью скачать PNG-открытку или получить бумажный экземпляр на кассе.",
        },
      ]),
    ],
  };

  return (
    <StorefrontShell settings={db.settings}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(certificateGraph),
        }}
      />
      <section className="py-8 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          <Breadcrumbs items={[{ label: "Подарочный сертификат" }]} />

          <div className="space-y-2.5 pt-1">
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#0F172A]">
              Подарочный сертификат «Почта Радости»
            </h1>
            <p className="max-w-3xl text-sm sm:text-base leading-relaxed text-[#475569]">
              Выберите номинал, стиль открытки, подпишите получателя и пожелание.
              Сертификат действует 6 месяцев на любые готовые подарки в зале ТРК
              «Галерея» и на печать фотосувениров на заказ.
            </p>
          </div>

          <GiftCertificateStudio settings={db.settings} />

          <div className="grid grid-cols-1 gap-6 border-t border-[#E7E0D6] pt-6 md:grid-cols-3">
            <div className="space-y-1.5">
              <h2 className="font-display text-base font-extrabold text-[#0F172A]">
                1. Соберите открытку
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-[#475569]">
                Укажите номинал от 500 до 5 000 ₽, выберите одну из 4 тем и
                скачайте готовый PNG-файл для отправки в мессенджер или печати.
              </p>
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-base font-extrabold text-[#0F172A]">
                2. Оформите и оплатите
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-[#475569]">
                Добавьте сертификат в корзину: мы закрепим номер заказа за вашим
                телефоном, выдадим чек и при желании упакуем бумажную открытку в зале.
              </p>
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-base font-extrabold text-[#0F172A]">
                3. Обменяйте на подарок
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-[#475569]">
                Получатель называет номер заказа на кассе в ТРК «Галерея», -1 этаж
                ({db.settings.hours}) и выбирает любой товар или печать на сумму сертификата.
              </p>
            </div>
          </div>
        </div>
      </section>
    </StorefrontShell>
  );
}
