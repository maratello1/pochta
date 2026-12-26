import { formatRub } from "@/lib/catalog";
import type { ShopSettings } from "@/types/cms";

export interface CorporateProposalLine {
  id: string;
  serviceId: string;
  serviceTitle: string;
  shortLabel: string;
  variantId?: string;
  variantMode: "order" | "stock";
  variantLabel: string;
  quantity: number;
  unitPrice: number;
  effectiveUnitPrice: number;
  baseTotal: number;
  finalTotal: number;
  savings: number;
  wholesaleApplied: boolean;
}

export interface CorporateProposalDocParams {
  settings: ShopSettings;
  lines: CorporateProposalLine[];
  organizationName: string;
  innOrTaxId: string;
  customerName: string;
  customerPhone: string;
  deadlineNote: string;
  customText: string;
  deliveryMethod: string;
  discountPercent: number;
  dateLabel: string;
  proposalNumber: string;
}

/**
 * Escapes untrusted strings strictly before interpolation into standalone HTML documents.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Formats a printable proposal date and short deterministic code suffix.
 */
export function formatProposalDate(date: Date): {
  dateLabel: string;
  codeSuffix: string;
} {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return {
    dateLabel: `${day}.${month}.${year}`,
    codeSuffix: `${year}${month}${day}`,
  };
}

/**
 * Builds a clean, self-contained A4 printable commercial proposal (KP) HTML5 document
 * with zero external requests and strict HTML escaping for all user inputs.
 */
export function buildStandaloneProposalHtml(
  params: CorporateProposalDocParams
): string {
  const {
    settings,
    lines,
    organizationName,
    innOrTaxId,
    customerName,
    customerPhone,
    deadlineNote,
    customText,
    deliveryMethod,
    discountPercent,
    dateLabel,
    proposalNumber,
  } = params;

  const grandBase = lines.reduce((s, l) => s + l.baseTotal, 0);
  const grandFinal = lines.reduce((s, l) => s + l.finalTotal, 0);
  const grandSavings = Math.max(0, grandBase - grandFinal);
  const grandQty = lines.reduce((s, l) => s + l.quantity, 0);

  const rowsHtml = lines
    .map(
      (line, idx) => `
      <tr>
        <td class="num">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(line.serviceTitle)}</strong>
          <div class="sub">${escapeHtml(line.variantLabel)}</div>
        </td>
        <td class="num">${line.quantity}&nbsp;шт.</td>
        <td class="num">${escapeHtml(formatRub(line.unitPrice))}</td>
        <td class="num">${
          line.wholesaleApplied
            ? `<span class="ok">−${discountPercent}% (${escapeHtml(formatRub(line.effectiveUnitPrice))})</span>`
            : escapeHtml(formatRub(line.effectiveUnitPrice))
        }</td>
        <td class="num strong">${escapeHtml(formatRub(line.finalTotal))}</td>
      </tr>`
    )
    .join("\n");

  const metaParts: string[] = [];
  if (organizationName.trim()) {
    metaParts.push(`<div><span>Заказчик:</span> <strong>${escapeHtml(organizationName.trim())}</strong></div>`);
  }
  if (innOrTaxId.trim()) {
    metaParts.push(`<div><span>ИНН / мероприятие:</span> ${escapeHtml(innOrTaxId.trim())}</div>`);
  }
  if (customerName.trim() || customerPhone.trim()) {
    const contact = [customerName.trim(), customerPhone.trim()].filter(Boolean).join(", ");
    metaParts.push(`<div><span>Контактное лицо:</span> ${escapeHtml(contact)}</div>`);
  }
  if (deadlineNote.trim()) {
    metaParts.push(`<div><span>Желаемый срок:</span> ${escapeHtml(deadlineNote.trim())}</div>`);
  }
  if (customText.trim()) {
    metaParts.push(`<div><span>Техническое задание:</span> ${escapeHtml(customText.trim())}</div>`);
  }
  metaParts.push(`<div><span>Способ получения:</span> ${escapeHtml(deliveryMethod)}</div>`);

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <title>Коммерческое предложение ${escapeHtml(proposalNumber)} | ${escapeHtml(settings.shopName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: #f5f1ea;
      color: #0f172a;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.45;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e7e0d6;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 8px 30px rgba(15, 23, 42, 0.08);
    }
    .stripe {
      height: 10px;
      background: repeating-linear-gradient(-45deg, #e11d48 0 14px, #ffffff 14px 22px, #1d4ed8 22px 36px, #ffffff 36px 44px);
    }
    .body { padding: 32px; }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      border-bottom: 2px dashed #e7e0d6;
      padding-bottom: 20px;
      margin-bottom: 20px;
    }
    .brand { font-size: 22px; font-weight: 800; color: #0f172a; margin: 0; }
    .brand span { color: #e11d48; }
    .muted { color: #475569; font-size: 12px; }
    .doc-id { text-align: right; white-space: nowrap; }
    .doc-id h1 { font-size: 16px; margin: 0 0 4px; color: #e11d48; }
    .meta {
      background: #faf7f2;
      border: 1px solid #e7e0d6;
      border-radius: 12px;
      padding: 14px 16px;
      margin-bottom: 20px;
      display: grid;
      gap: 6px;
    }
    .meta span { color: #475569; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    th, td {
      border-bottom: 1px solid #e7e0d6;
      padding: 10px 8px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #faf7f2;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #475569;
    }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .sub { color: #475569; font-size: 11px; margin-top: 2px; }
    .ok { color: #0f766e; font-weight: 700; }
    .strong { font-weight: 800; color: #0f172a; }
    .totals {
      margin-left: auto;
      max-width: 340px;
      background: #faf7f2;
      border: 1px solid #e7e0d6;
      border-radius: 12px;
      padding: 14px 16px;
      display: grid;
      gap: 6px;
    }
    .totals .row { display: flex; justify-content: space-between; gap: 12px; }
    .totals .grand {
      border-top: 1px dashed #cbd5e1;
      padding-top: 8px;
      margin-top: 4px;
      font-size: 18px;
      font-weight: 800;
      color: #e11d48;
    }
    .footer {
      margin-top: 28px;
      padding-top: 16px;
      border-top: 1px solid #e7e0d6;
      display: flex;
      justify-content: space-between;
      gap: 24px;
      font-size: 12px;
      color: #475569;
    }
    .sign {
      min-width: 220px;
      text-align: right;
    }
    .sign-line {
      margin-top: 28px;
      border-top: 1px solid #0f172a;
      padding-top: 4px;
      font-size: 11px;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border: none; box-shadow: none; border-radius: 0; max-width: none; }
      .body { padding: 18px 20px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="stripe"></div>
    <div class="body">
      <div class="head">
        <div>
          <p class="brand">ПОЧТА <span>Радости</span></p>
          <div class="muted">${escapeHtml(settings.legalForm)} ${escapeHtml(settings.legalName)}</div>
          <div class="muted">ИНН: ${escapeHtml(settings.inn)} &middot; ОГРНИП/ОГРН: ${escapeHtml(settings.ogrn)}</div>
          <div class="muted">${escapeHtml(settings.address)} &middot; ${escapeHtml(settings.hours)}</div>
          <div class="muted">Тел.: ${escapeHtml(settings.phoneDisplay)} &middot; Email: ${escapeHtml(settings.email)}</div>
        </div>
        <div class="doc-id">
          <h1>КП № ${escapeHtml(proposalNumber)}</h1>
          <div class="muted">от ${escapeHtml(dateLabel)}</div>
          <div class="muted">Действует 14 дней</div>
        </div>
      </div>

      <div class="meta">
        ${metaParts.join("\n        ")}
      </div>

      <table>
        <thead>
          <tr>
            <th class="num">#</th>
            <th>Позиция и формат печати</th>
            <th class="num">Тираж</th>
            <th class="num">Базовая / шт.</th>
            <th class="num">Со скидкой / шт.</th>
            <th class="num">Сумма</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="totals">
        <div class="row"><span>Всего изделий:</span><strong>${grandQty}&nbsp;шт.</strong></div>
        <div class="row"><span>Базовая стоимость:</span><span>${escapeHtml(formatRub(grandBase))}</span></div>
        ${
          grandSavings > 0
            ? `<div class="row ok"><span>Оптовая экономия (−${discountPercent}%):</span><strong>−${escapeHtml(formatRub(grandSavings))}</strong></div>`
            : ""
        }
        <div class="row grand"><span>Итого:</span><span>${escapeHtml(formatRub(grandFinal))}</span></div>
        <div class="muted">НДС не облагается. Оплата картой, СБП или по счёту для юрлиц.</div>
      </div>

      <div class="footer">
        <div>
          <strong>Условия производства</strong>
          <div>1. Бесплатная проверка и согласование макета до запуска в печать.</div>
          <div>2. Средний срок партии 10–30 шт.: от 1 рабочего дня.</div>
          <div>3. Выдача в ТРК «Галерея», -1 этаж или отправка СДЭК / ПВЗ Ozon.</div>
        </div>
        <div class="sign">
          <div>${escapeHtml(settings.legalForm)} ${escapeHtml(settings.legalName)}</div>
          <div class="sign-line">Подпись / М.П.</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Downloads the standalone printable A4 HTML proposal file safely to the user's device.
 */
export function downloadCorporateProposalHtml(
  params: CorporateProposalDocParams
): void {
  const html = buildStandaloneProposalHtml(params);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const safeCode = params.proposalNumber.replace(/[^a-zA-Z0-9_-]/g, "");
  const link = document.createElement("a");
  link.href = url;
  link.download = `KP-Pochta-Radosti-${safeCode || "quote"}.html`;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
