import type { OrderLead } from "@/types/cms";

const TELEGRAM_MAX_TEXT_LENGTH = 3900;

function cleanTelegramField(value: unknown, maxLen = 240): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Optional Telegram Bot notification hook for new orders.
 * Runs only when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are present in environment variables.
 */
export async function notifyOrderTelegram(
  order: OrderLead
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    return { ok: true, skipped: true };
  }

  const itemLines =
    order.items && order.items.length > 0
      ? order.items
          .slice(0, 30)
          .map(
            (item, idx) =>
              `${idx + 1}. ${cleanTelegramField(item.title, 120)} x ${item.quantity} (${cleanTelegramField(item.variantLabel, 80)}) — ${item.lineTotal} ₽${
                item.originalPhotoId ? " [300 DPI]" : ""
              }`
          )
          .join("\n")
      : `• ${cleanTelegramField(order.serviceTitle, 140)} x ${order.quantity} (${cleanTelegramField(order.variantLabel, 80)})`;

  const extraItemsNote =
    order.items && order.items.length > 30
      ? `\n…и ещё ${order.items.length - 30} поз. в админ-панели`
      : "";

  const lines = [
    `Новый заказ ${cleanTelegramField(order.id, 32)} — Почта Радости`,
    `Клиент: ${cleanTelegramField(order.customerName, 80)}`,
    `Телефон: ${cleanTelegramField(order.customerPhone, 40)}`,
    `Состав:\n${itemLines}${extraItemsNote}`,
    `Надпись / макет: ${cleanTelegramField(order.customText, 240)}`,
    order.promoCode
      ? `Промокод: ${cleanTelegramField(order.promoCode, 24)} (−${order.promoDiscount ?? 0} ₽)`
      : "",
    order.bonusSpent ? `Списано бонусов: −${order.bonusSpent} ₽` : "",
    `Итого: ${order.estimatedTotal} ₽`,
    `Получение: ${cleanTelegramField(order.deliveryMethod, 120)}`,
    order.originalPhotoId ? "Прикреплён оригинал 300 DPI в админ-панели." : "",
  ].filter(Boolean);

  const rawText = lines.join("\n");
  const text =
    rawText.length > TELEGRAM_MAX_TEXT_LENGTH
      ? `${rawText.slice(0, TELEGRAM_MAX_TEXT_LENGTH - 32)}\n…(обрезано, см. админ-панель)`
      : rawText;

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(4000),
      }
    );

    if (!res.ok) {
      const msg = `HTTP ${res.status}`;
      console.warn(`Telegram order hook returned ${msg}`);
      return { ok: false, error: msg };
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    console.warn("Telegram order hook failed cleanly without blocking order:", msg);
    return { ok: false, error: msg };
  }
}

export function isTelegramHookConfigured(): boolean {
  return Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() &&
      process.env.TELEGRAM_CHAT_ID?.trim()
  );
}
