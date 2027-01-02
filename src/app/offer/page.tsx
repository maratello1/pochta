import type { Metadata } from "next";
import { readStoreDb } from "@/lib/db";
import { LegalPageLayout } from "@/components/LegalPageLayout";
import {
  DEFAULT_OG_IMAGE_PATH,
  buildBreadcrumbListJsonLd,
  buildPageMetadata,
  safeJsonLd,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Публичная оферта, доставка и возврат — Почта Радости",
  description:
    "Условия заказа, изготовления персонализированных сувениров, оплаты (54-ФЗ), доставки через Ozon/СДЭК и возврата товара (ст. 494 ГК РФ, ст. 26.1 ЗоЗПП).",
  path: "/offer",
  image: DEFAULT_OG_IMAGE_PATH,
  imageAlt: "Публичная оферта и информация для потребителей — Почта Радости",
});

/**
 * Public Offer & Consumer Rights page (Civil Code Art. 494, Consumer Protection Law, 54-FZ).
 */
export default async function OfferPage() {
  const { settings } = await readStoreDb();

  const breadcrumbSchema = buildBreadcrumbListJsonLd(
    [
      { name: "Главная", path: "/" },
      { name: "Публичная оферта", path: "/offer" },
    ],
    true
  );

  return (
    <LegalPageLayout
      settings={settings}
      activeDoc="offer"
      title="Публичная оферта и информация для потребителей"
      subtitle="Условия заказа, оплаты (54-ФЗ), доставки и возврата товаров по ст. 494 ГК РФ и Закону РФ «О защите прав потребителей»."
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(breadcrumbSchema),
        }}
      />
      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          1. Общие положения и предмет оферты
        </h2>
        <p>
          Продавец ({settings.legalForm} {settings.legalName}, ИНН {settings.inn},
          ОГРНИП/ОГРН {settings.ogrn}, адрес: {settings.legalAddress}) публикует
          настоящее предложение о заключении договора розничной купли-продажи и
          выполнения работ по нанесению индивидуальных изображений на сувенирную
          продукцию в соответствии со ст. 437 и ст. 494 Гражданского кодекса РФ.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          2. Порядок оформления заказа и согласования макета
        </h2>
        <p>
          Оформление заявки на сайте в калькуляторе носит предварительный
          характер для расчёта стоимости (включая оптовую скидку{" "}
          {settings.discountPercent}% при тираже от 10 единиц для позиций,
          участвующих в акции). Перед запуском индивидуальной печати менеджер
          студии ({settings.telegramManagerHandle} или WhatsApp {settings.phoneDisplay})
          согласует с покупателем итоговый цифровой макет, текст надписи и точное
          время готовности.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          3. Оплата, применение ККТ (54-ФЗ) и получение заказа
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-[#475569]">
          <li>
            Оплата принимается в рублях РФ наличными, банковской картой, через
            СБП / QR-код или по счёту для юридических лиц.
          </li>
          <li>{settings.kktInfo}.</li>
          <li>{settings.ozonNote}.</li>
          <li>
            Режим работы точки самовывоза: {settings.hours} ({settings.address}).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          4. Условия возврата и обмена (ст. 26.1 ЗоЗПП)
        </h2>
        <p>{settings.returnPolicySummary}</p>
        <p>
          Для оформления возврата или устранения производственного недостатка
          достаточно обратиться в магазин по адресу {settings.address} либо
          написать на {settings.email} / WhatsApp {settings.phoneDisplay} с
          приложением фото изделия и чека.
        </p>
      </section>
    </LegalPageLayout>
  );
}
