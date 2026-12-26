import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  CreditCard,
  MapPin,
  Package,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { DeliveryEstimatorClient } from "@/components/DeliveryEstimatorClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Доставка, самовывоз и оплата в Нальчике и по РФ | Почта Радости",
  description:
    "Самовывоз из ТРК «Галерея» (-1 этаж, ул. Кирова, 1Д), курьерская доставка по Нальчику, отправка заказов через ПВЗ Ozon, СДЭК и Почту России.",
};

export default async function DeliveryPage() {
  const db = await readStoreDb();
  const rawSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
      ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}`
      : "http://localhost:3010");
  const baseUrl = rawSiteUrl.replace(/\/$/, "");

  const deliveryGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Главная",
            item: `${baseUrl}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Доставка, самовывоз и оплата",
            item: `${baseUrl}/delivery`,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "Можно ли забрать заказ попутно при получении посылки в ПВЗ Ozon?",
            acceptedAnswer: {
              "@type": "Answer",
              text: `Да! Наша студия находится рядом с ПВЗ Ozon в ТРК «Галерея» (-1 этаж, ул. Кирова, 1Д). Оформите кружку, фотопечать 10×15 или брелок онлайн заранее — заказ будет готов к вашему приходу.`,
            },
          },
          {
            "@type": "Question",
            name: "Какие способы оплаты и доставки доступны?",
            acceptedAnswer: {
              "@type": "Answer",
              text: `Оплата картой, через СБП/QR, наличными и по счёту для юрлиц (от 10 шт.). Самовывоз ежедневно ${db.settings.hours}, доставка по Нальчику и по РФ (Ozon ПВЗ, СДЭК, Почта России).`,
            },
          },
        ],
      },
    ],
  };

  return (
    <StorefrontShell settings={db.settings}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(deliveryGraph).replace(/</g, "\\u003c"),
        }}
      />
      <section className="py-8 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          <Breadcrumbs items={[{ label: "Доставка, самовывоз и оплата" }]} />

          <div className="rounded-3xl border border-[#E4E7EC] bg-white p-6 sm:p-8 shadow-xs space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 font-mono-num text-xs font-bold uppercase tracking-wider text-[#E11D48]">
              <Truck className="h-3.5 w-3.5" />
              Самовывоз и отправка по всей России
            </span>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#111318]">
              Доставка, самовывоз и оплата заказов
            </h1>
            <p className="max-w-3xl text-sm sm:text-base leading-relaxed text-[#525866]">
              Забирайте готовые подарки и заказы печати лично на цокольном этаже
              ТРК «Галерея» или оформляйте отправку по Нальчику, КБР и регионам
              России удобным для вас способом.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <article className="rounded-3xl border border-[#E4E7EC] bg-white p-6 shadow-xs space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                <MapPin className="h-4 w-4 shrink-0" />
                <span>Самовывоз в Нальчике</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111318]">
                ТРК «Галерея», цокольный этаж (−1)
              </h2>
              <p className="text-sm leading-relaxed text-[#525866]">
                {db.settings.address}. {db.settings.landmark}.{" "}
                {db.settings.parkingText}.
              </p>
              <div className="inline-flex items-center gap-2 rounded-xl bg-[#F4F5F7] px-3.5 py-2 text-xs font-bold text-[#111318]">
                <Clock className="h-4 w-4 text-[#E11D48]" />
                <span>{db.settings.hours}, без перерывов и выходных</span>
              </div>
            </article>

            <article className="rounded-3xl border border-[#E4E7EC] bg-white p-6 shadow-xs space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                <Package className="h-4 w-4 shrink-0" />
                <span>Курьер, Ozon ПВЗ, СДЭК и Почта РФ</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111318]">
                Доставка по городу и в любой регион
              </h2>
              <p className="text-sm leading-relaxed text-[#525866]">
                По Нальчику передаём готовые подарки курьером / Яндекс Доставкой
                в день готовности. В другие города: {db.settings.ozonNote}.
              </p>
            </article>

            <article className="rounded-3xl border border-[#E4E7EC] bg-white p-6 shadow-xs space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0284C7]">
                <CreditCard className="h-4 w-4 shrink-0" />
                <span>Способы оплаты</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111318]">
                Карта, СБП / QR, наличные, расчётный счёт
              </h2>
              <p className="text-sm leading-relaxed text-[#525866]">
                В розничной точке принимаем банковские карты, перевод по СБП /
                QR-коду и наличные. Для организаций при оптовых тиражах от 10 шт.
                выставляем счёт на оплату. {db.settings.kktInfo}.
              </p>
            </article>

            <article className="rounded-3xl border border-[#E4E7EC] bg-white p-6 shadow-xs space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FF6A00]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Условия возврата и гарантия</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111318]">
                Готовые подарки и индивидуальная печать
              </h2>
              <p className="text-sm leading-relaxed text-[#525866]">
                {db.settings.returnPolicySummary}
              </p>
              <Link
                href="/offer"
                className="inline-flex items-center gap-1 text-sm font-bold text-[#E11D48] hover:underline"
              >
                <span>Читать полную публичную оферту</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            </article>
          </div>

          <div className="rounded-3xl border border-sky-200/90 bg-gradient-to-r from-sky-50/90 via-white to-amber-50/70 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <p className="font-mono-num text-xs font-extrabold uppercase tracking-wider text-[#0369A1]">
                Быстрый сценарий в ТРК «Галерея»
              </p>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111318]">
                Совместите заказ с походом в ПВЗ Ozon на -1 этаже
              </h2>
              <p className="text-sm text-[#525866] max-w-3xl">
                Идёте забирать посылку Ozon? Оформите кружку с фото, магнит, значок или печать фотографий 10×15 онлайн за 30 минут до визита — заберёте готовый заказ попутно без очереди и ожидания.
              </p>
            </div>
            <Link
              href="/express"
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#0284C7] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0369A1]"
            >
              <span>Экспресс к ПВЗ Ozon за 30 мин</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          </div>

          <DeliveryEstimatorClient settings={db.settings} />

          <div className="flex flex-wrap gap-3">
            <Link
              href="/catalog"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-3 text-sm font-bold text-white hover:bg-[#BE123C]"
            >
              <span>Выбрать подарок в каталоге</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
            <Link
              href="/services"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border-2 border-[#111318] bg-white px-6 py-3 text-sm font-bold text-[#111318] hover:bg-[#111318] hover:text-white"
            >
              <span>Услуги печати на заказ</span>
            </Link>
            <Link
              href="/corporate"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-6 py-3 text-sm font-bold text-[#9A3412] hover:border-[#FF6A00]"
            >
              <span>Корпоративные тиражи от 10 шт.</span>
            </Link>
            <Link
              href="/orders"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#E4E7EC] bg-white px-6 py-3 text-sm font-bold text-[#111318] hover:border-[#E11D48] hover:text-[#E11D48]"
            >
              <span>Проверить статус заказа</span>
            </Link>
          </div>
        </div>
      </section>
    </StorefrontShell>
  );
}
