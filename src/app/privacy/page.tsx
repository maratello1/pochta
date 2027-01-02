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
  title: "Политика конфиденциальности (152-ФЗ) — Почта Радости",
  description:
    "Политика обработки и защиты персональных данных пользователей сайта студии печати и магазина подарков «Почта Радости» (г. Нальчик).",
  path: "/privacy",
  image: DEFAULT_OG_IMAGE_PATH,
  imageAlt: "Политика конфиденциальности (152-ФЗ) — Почта Радости",
});

/**
 * 152-FZ Privacy Policy page backed by live operator requisites from store-db.json.
 */
export default async function PrivacyPage() {
  const { settings } = await readStoreDb();

  const breadcrumbSchema = buildBreadcrumbListJsonLd(
    [
      { name: "Главная", path: "/" },
      { name: "Политика конфиденциальности", path: "/privacy" },
    ],
    true
  );

  return (
    <LegalPageLayout
      settings={settings}
      activeDoc="privacy"
      title="Политика конфиденциальности и обработки персональных данных"
      subtitle="Редакция в соответствии с Федеральным законом от 27.07.2006 № 152-ФЗ «О персональных данных»."
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(breadcrumbSchema),
        }}
      />
      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          1. Общие положения и сведения об Операторе
        </h2>
        <p>
          Настоящая Политика определяет порядок обработки и защиты персональных
          данных пользователей сайта студии печати и магазина подарков «
          {settings.shopName}» (далее — Оператор: {settings.legalForm},{" "}
          {settings.legalName}, ИНН {settings.inn}, ОГРНИП/ОГРН {settings.ogrn},
          адрес: {settings.legalAddress}).
        </p>
        <p>{settings.rknNoticeStatus}.</p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          2. Какие персональные данные обрабатываются и с какой целью
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-[#475569]">
          <li>
            <strong className="text-[#0F172A]">Имя и номер телефона / контакт в мессенджере</strong>{" "}
            — для расчёта стоимости заказа, согласования макета печати, уведомления о
            готовности подарка и организации выдачи в ТРК «Галерея» (-1 этаж) или доставки
            через ПВЗ Ozon, СДЭК, Почту России.
          </li>
          <li>
            <strong className="text-[#0F172A]">Комментарий, текст пожелания и параметры изделия</strong>{" "}
            — для персонализации кружки, футболки, диплома, рамки или сувенира.
          </li>
          <li>
            <strong className="text-[#0F172A]">Технические файлы cookie и настройки интерфейса</strong>{" "}
            — для стабильной работы сайта, сохранения выбранного режима доступности
            (ГОСТ Р 52872-2019) и настроек согласия на cookie.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          3. Локализация баз данных и передача третьим лицам
        </h2>
        <p>
          Запись, систематизация, накопление и хранение персональных данных
          граждан Российской Федерации осуществляются с использованием баз данных,
          находящихся на территории Российской Федерации (ч. 5 ст. 18 152-ФЗ).
          Оператор не продаёт и не раскрывает персональные данные третьим лицам, за
          исключением случаев, прямо предусмотренных законодательством РФ или
          необходимых для доставки заказа выбранной клиентом службой (Ozon, СДЭК,
          Почта России).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          4. Использование cookie-файлов
        </h2>
        <p>
          На сайте применяется обязательное разделение cookie на необходимые
          технические (обеспечивают безопасность и оформление заявки) и
          аналитические (отключены по умолчанию до нажатия пользователем кнопки
          согласия в cookie-баннере). Изменить или отозвать выбор можно в любой
          момент через кнопку «Настройки Cookie» в подвале сайта.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          5. Права субъекта персональных данных и контакты для обращений
        </h2>
        <p>
          Вы вправе запросить сведения об обрабатываемых данных, потребовать их
          уточнения, блокирования или уничтожения, а также отозвать согласие на
          обработку персональных данных, направив обращение на электронную почту{" "}
          <a
            href={`mailto:${settings.email}`}
            className="font-bold text-[#E11D48] underline underline-offset-2"
          >
            {settings.email}
          </a>{" "}
          либо по телефону {settings.phoneDisplay}.
        </p>
      </section>
    </LegalPageLayout>
  );
}
