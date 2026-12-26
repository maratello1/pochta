import type { Metadata } from "next";
import Link from "next/link";
import { readStoreDb } from "@/lib/db";
import { LegalPageLayout } from "@/components/LegalPageLayout";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Согласие на обработку персональных данных (152-ФЗ) — Почта Радости",
  description:
    "Текст согласия субъекта на обработку персональных данных при оформлении заказа на сайте студии печати «Почта Радости» (Нальчик).",
};

/**
 * 152-FZ Article 9 explicit personal data processing consent text page.
 */
export default async function ConsentPage() {
  const { settings } = await readStoreDb();

  return (
    <LegalPageLayout
      settings={settings}
      activeDoc="consent"
      title="Согласие на обработку персональных данных"
      subtitle="Документ предоставляется пользователю перед простановкой отметки в чекбоксе формы заказа (ч. 1 ст. 9 152-ФЗ)."
    >
      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          1. Волеизъявление пользователя (отдельный документ по ст. 9 152-ФЗ)
        </h2>
        <p>
          Отмечая пустой (не заполненный по умолчанию) чекбокс «Я даю согласие на
          обработку персональных данных» в формах калькулятора заказа, оформления
          корзины (<Link href="/checkout" className="underline text-[#0F766E]">/checkout</Link>),
          быстрого заказа в 1 клик, корпоративного портала или подписки на
          поступление товара на сайте «{settings.shopName}», я свободно, своей
          волей и в своём интересе даю конкретное, предметное, информированное,
          сознательное и однозначное согласие Оператору ({settings.legalForm}{" "}
          {settings.legalName}, ИНН {settings.inn}, адрес: {settings.legalAddress})
          на обработку моих персональных данных. Настоящее согласие оформляется
          как самостоятельный документ отдельно от оферты и политики
          конфиденциальности.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          2. Перечень данных, цели обработки и локализация ресурсов
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-[#475569]">
          <li>Имя / обращение клиента и текст публичного отзыва или вопроса (при отправке в карточке);</li>
          <li>Контактный номер телефона или аккаунт в WhatsApp / Telegram;</li>
          <li>Выбранная услуга или товар, надпись к макету, загружаемое изображение, бонусные начисления и способ получения.</li>
        </ul>
        <p>
          Цель обработки: расчёт стоимости тиража, обратная связь с менеджером
          студии, согласование дизайн-макета, изготовление заказа, ведение
          личного кабинета и бонусной карты, уведомление о поступлении товара и
          выдача/отправка покупки. Шрифты сайта загружаются исключительно с
          собственного сервера (без обращения к внешним серверам Google Fonts и
          без передачи IP-адресов за рубеж). Статус уведомления в Роскомнадзор:{" "}
          <strong className="text-[#0F172A]">{settings.rknNoticeStatus}</strong>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          3. Перечень действий, срок и порядок отзыва согласия
        </h2>
        <p>
          Оператор осуществляет сбор, запись, систематизацию, накопление,
          хранение на территории Российской Федерации, уточнение, использование и
          уничтожение персональных данных. Согласие действует до достижения целей
          обработки (исполнения заказа и предусмотренных законом сроков хранения)
          или до момента его отзыва пользователем.
        </p>
        <p>
          Согласие может быть отозвано в любой момент путём направления
          письменного уведомления на адрес электронной почты{" "}
          <a
            href={`mailto:${settings.email}`}
            className="font-bold text-[#E11D48] underline underline-offset-2"
          >
            {settings.email}
          </a>
          . Оператор прекращает обработку и уничтожает данные в сроки,
          установленные ст. 21 152-ФЗ. Полные правила обработки изложены в{" "}
          <Link
            href="/privacy"
            className="font-bold text-[#E11D48] underline underline-offset-2"
          >
            Политике конфиденциальности
          </Link>
          .
        </p>
      </section>
    </LegalPageLayout>
  );
}
