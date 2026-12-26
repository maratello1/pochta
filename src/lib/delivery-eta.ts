export interface DeliveryEtaInfo {
  pickupHeadline: string;
  pickupDetail: string;
  courierEstimate: string;
  ozonEstimate: string;
  isOpenNow: boolean;
}

/**
 * Computes real-time studio pickup, Nalchik courier, and Ozon/CDEK dispatch estimates
 * calibrated to Europe/Moscow (Nalchik, UTC+3) operating hours 10:00–21:00.
 */
export function computeNalchikDeliveryEta(input: {
  kind: "product" | "service";
  turnaround?: string;
  inStock?: boolean;
  now?: Date;
}): DeliveryEtaInfo {
  const now = input.now ?? new Date();
  let hour = 14;
  let minute = 0;

  try {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Moscow",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = fmt.format(now).split(":");
    hour = Number.parseInt(parts[0] ?? "14", 10);
    minute = Number.parseInt(parts[1] ?? "0", 10);
  } catch {
    hour = (now.getUTCHours() + 3) % 24;
    minute = now.getUTCMinutes();
  }

  const minutesNow = hour * 60 + minute;
  const isOpenNow = minutesNow >= 10 * 60 && minutesNow < 21 * 60;
  const beforeEveningCutoff = minutesNow >= 10 * 60 && minutesNow < 19 * 60 + 30;
  const turnaroundLower = (input.turnaround ?? "").toLowerCase();
  const needsNextDay =
    turnaroundLower.includes("1-2") ||
    turnaroundLower.includes("2-3") ||
    turnaroundLower.includes("до 3") ||
    turnaroundLower.includes("1 день");

  if (input.kind === "product") {
    if (input.inStock === false) {
      return {
        pickupHeadline: "Поступление и сборка под запрос",
        pickupDetail: "Оставьте контакт в листе ожидания — напишем сразу при завозе",
        courierEstimate: "После поступления в зал",
        ozonEstimate: "По тарифам ПВЗ Ozon / СДЭК",
        isOpenNow,
      };
    }

    if (isOpenNow && minutesNow < 20 * 60 + 30) {
      return {
        pickupHeadline: "Заберите сегодня через 15 минут",
        pickupDetail: "ТРК «Галерея», -1 этаж (открыто до 21:00)",
        courierEstimate: "Сегодня за 1–2 часа по Нальчику",
        ozonEstimate: "Передача в ПВЗ Ozon — сегодня/завтра",
        isOpenNow,
      };
    }

    return {
      pickupHeadline: "Готово к выдаче завтра с 10:00",
      pickupDetail: "Отложим в зале ТРК «Галерея», -1 этаж",
      courierEstimate: "Завтра утром с 10:30 по Нальчику",
      ozonEstimate: "Отправка через ПВЗ Ozon завтра",
      isOpenNow,
    };
  }

  // Print studio services
  if (!needsNextDay && beforeEveningCutoff) {
    return {
      pickupHeadline: `Печать и выдача сегодня (${input.turnaround || "от 30 мин"})`,
      pickupDetail: "Сразу начнём работу после подтверждения макета (открыто до 21:00)",
      courierEstimate: "Курьер по Нальчику — сегодня в день готовности",
      ozonEstimate: "Отправка по РФ (Ozon / СДЭК) — завтра",
      isOpenNow,
    };
  }

  return {
    pickupHeadline: needsNextDay
      ? "Печать за 1 рабочий день — выдача завтра"
      : "Печать утром — выдача завтра к 10:40",
    pickupDetail: "Запустите заказ сейчас, мастер возьмёт макет в первую смену с 10:00",
    courierEstimate: "Курьер по Нальчику — сразу после готовности",
    ozonEstimate: "Отправка через ПВЗ Ozon / СДЭК — 1–3 дня по РФ",
    isOpenNow,
  };
}
