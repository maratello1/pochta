import type { OrderLead } from "@/types/cms";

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
          .map(
            (item, idx) =>
              `${idx + 1}. ${item.title} x ${item.quantity} (${item.variantLabel}) — ${item.lineTotal} ₽${
                item.originalPhotoId ? " [300 DPI]" : ""
              }`
          )
          .join("\n")
      : `• ${order.serviceTitle} x ${order.quantity} (${order.variantLabel})`;

  const lines = [
    `Новый заказ ${order.id} — Почта Радости`,
    `Клиент: ${order.customerName}`,
    `Телефон: ${order.customerPhone}`,
    `Состав:\n${itemLines}`,
    `Надпись / макет: ${order.customText}`,
    order.promoCode
      ? `Промокод: ${order.promoCode} (−${order.promoDiscount ?? 0} ₽)`
      : "",
    order.bonusSpent ? `Списано бонусов: −${order.bonusSpent} ₽` : "",
    `Итого: ${order.estimatedTotal} ₽`,
    `Получение: ${order.deliveryMethod}`,
    order.originalPhotoId ? "Прикреплён оригинал 300 DPI в админ-панели." : "",
  ].filter(Boolean);

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: lines.join("\n"),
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
