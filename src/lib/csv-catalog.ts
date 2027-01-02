import type {
  CatalogVariant,
  ProductCategory,
  ProductItem,
  ServiceCategory,
  ServiceItem,
  ServiceSpec,
} from "@/types/cms";

export type CsvCatalogType = "products" | "services";

export const CSV_UTF8_BOM = "\uFEFF";
export const CSV_MAX_BYTES = 1 * 1024 * 1024;
export const CSV_MAX_ROWS = 200;
export const CSV_MAX_COLUMNS = 32;

export const PRODUCT_CSV_COLUMNS = [
  "id",
  "title",
  "shortLabel",
  "category",
  "priceDisplay",
  "inStock",
  "stockQty",
  "badge",
  "description",
  "imageUrl",
  "variantsJson",
] as const;

export const SERVICE_CSV_COLUMNS = [
  "id",
  "title",
  "shortLabel",
  "category",
  "priceOrder",
  "priceStock",
  "priceDisplay",
  "turnaround",
  "badge",
  "featured",
  "active",
  "wholesaleEligible",
  "mockupType",
  "description",
  "imageUrl",
  "specsJson",
  "variantsJson",
] as const;

export interface CsvValidationError {
  row: number;
  field: string;
  message: string;
}

export interface CsvRowChange {
  id: string;
  title: string;
  action: "create" | "update" | "unchanged";
  changedFields: string[];
}

export interface CsvImportSummary {
  toCreate: number;
  toUpdate: number;
  unchanged: number;
  errorCount: number;
}

export interface CsvImportPreview<T> {
  ok: boolean;
  type: CsvCatalogType;
  totalRows: number;
  delimiter: "," | ";";
  summary: CsvImportSummary;
  changes: CsvRowChange[];
  errors: CsvValidationError[];
  mergedItems: T[];
}

const VALID_PRODUCT_CATEGORIES = new Set<ProductCategory>([
  "anime_kpop",
  "blindboxes_toys",
  "games_antistress",
  "packaging_sweets",
  "stationery",
]);

const VALID_SERVICE_CATEGORIES = new Set<ServiceCategory>([
  "mugs",
  "textile",
  "frames_diplomas",
  "souvenirs_puzzles",
  "photo_print",
]);

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{2,80}$/;
const FORMULA_TRIGGER_REGEX = /^[\s\u0000-\u001F]*[=+\-@]|^[\t\r\n]/;

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\0/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .trim()
    .slice(0, maxLength);
}

function cleanUrl(value: string): { ok: true; url: string } | { ok: false } {
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!cleaned) return { ok: true, url: "" };
  if (
    cleaned.startsWith("/") &&
    !cleaned.startsWith("//") &&
    !cleaned.startsWith("/\\")
  ) {
    return { ok: true, url: cleaned.slice(0, 500) };
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return { ok: true, url: parsed.toString().slice(0, 500) };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

/**
 * Neutralizes spreadsheet CSV formula injection (DDE / Excel / Calc / Sheets)
 * by prefixing cells that begin with `=`, `+`, `-`, `@`, `\t`, or `\r`
 * (including after leading whitespace) with a single quote.
 */
export function neutralizeCsvFormula(value: string): string {
  const withoutNulls = value.replace(/\0/g, "");
  if (withoutNulls.length === 0) return "";
  if (FORMULA_TRIGGER_REGEX.test(withoutNulls)) {
    return `'${withoutNulls}`;
  }
  return withoutNulls;
}

/**
 * Formats and quotes a single value according to RFC 4180 with formula-injection neutralization.
 */
export function serializeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  const safe = neutralizeCsvFormula(String(value));
  const needsQuotes =
    safe.includes(",") ||
    safe.includes(";") ||
    safe.includes('"') ||
    safe.includes("\n") ||
    safe.includes("\r") ||
    safe.startsWith(" ") ||
    safe.endsWith(" ");
  if (!needsQuotes) return safe;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Serializes catalog products into RFC 4180 CSV with UTF-8 BOM for Russian Excel compatibility.
 */
export function serializeProductsToCsv(products: ProductItem[]): string {
  const lines: string[] = [PRODUCT_CSV_COLUMNS.join(",")];
  for (const prod of products) {
    const row = [
      prod.id,
      prod.title,
      prod.shortLabel,
      prod.category,
      prod.priceDisplay,
      prod.inStock,
      prod.stockQty === undefined || prod.stockQty === null ? "" : prod.stockQty,
      prod.badge ?? "",
      prod.description,
      prod.imageUrl,
      prod.variants && prod.variants.length > 0
        ? JSON.stringify(prod.variants)
        : "",
    ];
    lines.push(row.map(serializeCsvCell).join(","));
  }
  return `${CSV_UTF8_BOM}${lines.join("\r\n")}\r\n`;
}

/**
 * Serializes catalog services into RFC 4180 CSV with UTF-8 BOM for Russian Excel compatibility.
 */
export function serializeServicesToCsv(services: ServiceItem[]): string {
  const lines: string[] = [SERVICE_CSV_COLUMNS.join(",")];
  for (const srv of services) {
    const row = [
      srv.id,
      srv.title,
      srv.shortLabel,
      srv.category,
      srv.priceOrder,
      srv.priceStock === null ? "" : srv.priceStock,
      srv.priceDisplay,
      srv.turnaround,
      srv.badge ?? "",
      srv.featured,
      srv.active,
      srv.wholesaleEligible,
      srv.mockupType,
      srv.description,
      srv.imageUrl,
      srv.specs && srv.specs.length > 0 ? JSON.stringify(srv.specs) : "",
      srv.variants && srv.variants.length > 0
        ? JSON.stringify(srv.variants)
        : "",
    ];
    lines.push(row.map(serializeCsvCell).join(","));
  }
  return `${CSV_UTF8_BOM}${lines.join("\r\n")}\r\n`;
}

function detectDelimiter(text: string): "," | ";" {
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes) {
      if (ch === "\n" || ch === "\r") break;
      if (ch === ",") commas += 1;
      if (ch === ";") semicolons += 1;
    }
  }
  return semicolons > commas ? ";" : ",";
}

/**
 * Strict RFC 4180 CSV parser supporting UTF-8 BOM stripping, escaped quotes,
 * embedded newlines, CRLF/LF/CR endings, row/column caps, and RU Excel `;` auto-detection.
 */
export function parseRfc4180Csv(
  rawInput: string,
  maxRows = CSV_MAX_ROWS
):
  | { ok: true; delimiter: "," | ";"; rows: string[][] }
  | { ok: false; error: string } {
  const input = rawInput.startsWith(CSV_UTF8_BOM)
    ? rawInput.slice(1)
    : rawInput;

  if (input.trim().length === 0) {
    return { ok: false, error: "CSV-файл пуст." };
  }

  const delimiter = detectDelimiter(input);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let atFieldStart = true;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && atFieldStart) {
      inQuotes = true;
      atFieldStart = false;
      continue;
    }

    if (ch === delimiter) {
      row.push(field);
      field = "";
      atFieldStart = true;
      if (row.length > CSV_MAX_COLUMNS) {
        return {
          ok: false,
          error: `Превышен лимит столбцов CSV (максимум ${CSV_MAX_COLUMNS}).`,
        };
      }
      continue;
    }

    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") {
        i += 1;
      }
      row.push(field);
      field = "";
      atFieldStart = true;
      if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row);
        if (rows.length > maxRows + 1) {
          return {
            ok: false,
            error: `Превышен лимит строк CSV (максимум ${maxRows} позиций за один импорт).`,
          };
        }
      }
      row = [];
      continue;
    }

    field += ch;
    atFieldStart = false;
  }

  if (inQuotes) {
    return {
      ok: false,
      error: "Незакрытая кавычка в CSV-файле (ошибка формата RFC 4180).",
    };
  }

  row.push(field);
  if (row.some((cell) => cell.trim().length > 0)) {
    rows.push(row);
    if (rows.length > maxRows + 1) {
      return {
        ok: false,
        error: `Превышен лимит строк CSV (максимум ${maxRows} позиций за один импорт).`,
      };
    }
  }

  if (rows.length === 0) {
    return { ok: false, error: "CSV-файл не содержит строк с данными." };
  }

  return { ok: true, delimiter, rows };
}

function parseBooleanCell(raw: string): boolean | null {
  const lower = raw.trim().toLowerCase();
  if (lower === "true" || lower === "1" || lower === "да" || lower === "yes") {
    return true;
  }
  if (lower === "false" || lower === "0" || lower === "нет" || lower === "no") {
    return false;
  }
  return null;
}

function parseIntegerCell(
  raw: string,
  min: number,
  max: number
): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  const num = Number.parseInt(cleaned, 10);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

function parseVariantsJsonCell(
  raw: string
): { ok: true; value: CatalogVariant[] | undefined } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: undefined };
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) {
      return { ok: false, error: "variantsJson должен быть JSON-массивом." };
    }
    const variants: CatalogVariant[] = [];
    for (let i = 0; i < Math.min(parsed.length, 16); i++) {
      const entry = parsed[i];
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        return { ok: false, error: `Элемент variantsJson[${i}] должен быть объектом.` };
      }
      const rec = entry as Record<string, unknown>;
      const label = cleanText(rec.label, 80);
      if (!label) {
        return { ok: false, error: `У variantsJson[${i}] отсутствует label.` };
      }
      const priceNum = Number(rec.price);
      if (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 500_000) {
        return { ok: false, error: `У variantsJson[${i}] некорректная цена.` };
      }
      const id = cleanText(rec.id, 40) || `var-${i + 1}`;
      const mode =
        rec.mode === "stock" || rec.mode === "order" ? rec.mode : undefined;
      variants.push({
        id,
        label,
        price: Math.round(priceNum),
        ...(mode ? { mode } : {}),
      });
    }
    return { ok: true, value: variants.length > 0 ? variants : undefined };
  } catch {
    return { ok: false, error: "Невалидный JSON в поле variantsJson." };
  }
}

function parseSpecsJsonCell(
  raw: string
): { ok: true; value: ServiceSpec[] } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: [] };
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) {
      return { ok: false, error: "specsJson должен быть JSON-массивом." };
    }
    const specs: ServiceSpec[] = [];
    for (let i = 0; i < Math.min(parsed.length, 12); i++) {
      const entry = parsed[i];
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        return { ok: false, error: `Элемент specsJson[${i}] должен быть объектом.` };
      }
      const rec = entry as Record<string, unknown>;
      const label = cleanText(rec.label, 80);
      const value = cleanText(rec.value, 120);
      if (!label || !value) {
        return { ok: false, error: `У specsJson[${i}] нужны поля label и value.` };
      }
      specs.push({ label, value });
    }
    return { ok: true, value: specs };
  } catch {
    return { ok: false, error: "Невалидный JSON в поле specsJson." };
  }
}

function buildHeaderIndex(headerRow: string[]): Map<string, number> {
  const map = new Map<string, number>();
  headerRow.forEach((cell, idx) => {
    const normalized = cell.trim().replace(/\0/g, "").toLowerCase();
    if (normalized && !map.has(normalized)) {
      map.set(normalized, idx);
    }
  });
  return map;
}

function getCell(
  row: string[],
  headers: Map<string, number>,
  name: string
): { present: boolean; value: string } {
  const idx = headers.get(name.toLowerCase());
  if (idx === undefined) return { present: false, value: "" };
  return { present: true, value: row[idx] ?? "" };
}

function formatServicePriceDisplay(
  priceOrder: number,
  priceStock: number | null
): string {
  if (priceStock !== null && Number.isFinite(priceStock)) {
    return `${priceStock} ₽ из наличия · ${priceOrder} ₽ на заказ`;
  }
  return `${priceOrder} ₽ на заказ`;
}

function diffFields<T extends object>(
  prev: T,
  next: T,
  keys: Array<keyof T>
): string[] {
  const changed: string[] = [];
  for (const key of keys) {
    const a = prev[key];
    const b = next[key];
    if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) {
      changed.push(String(key));
    }
  }
  return changed;
}

/**
 * Parses and strictly validates a products CSV file against existing catalog items.
 * Performs upsert by `id`: unmentioned existing products remain untouched.
 */
export function parseProductsCsv(
  csvText: string,
  existingProducts: ProductItem[]
): CsvImportPreview<ProductItem> {
  const parsed = parseRfc4180Csv(csvText, CSV_MAX_ROWS);
  if (!parsed.ok) {
    return {
      ok: false,
      type: "products",
      totalRows: 0,
      delimiter: ",",
      summary: { toCreate: 0, toUpdate: 0, unchanged: 0, errorCount: 1 },
      changes: [],
      errors: [{ row: 1, field: "file", message: parsed.error }],
      mergedItems: existingProducts,
    };
  }

  const headers = buildHeaderIndex(parsed.rows[0]);
  const errors: CsvValidationError[] = [];
  for (const requiredCol of ["id", "title", "category"]) {
    if (!headers.has(requiredCol)) {
      errors.push({
        row: 1,
        field: requiredCol,
        message: `Отсутствует обязательный столбец «${requiredCol}».`,
      });
    }
  }
  if (errors.length > 0) {
    return {
      ok: false,
      type: "products",
      totalRows: parsed.rows.length - 1,
      delimiter: parsed.delimiter,
      summary: { toCreate: 0, toUpdate: 0, unchanged: 0, errorCount: errors.length },
      changes: [],
      errors,
      mergedItems: existingProducts,
    };
  }

  const existingById = new Map(existingProducts.map((p) => [p.id, p]));
  const updatedById = new Map<string, ProductItem>();
  const createdItems: ProductItem[] = [];
  const seenIds = new Set<string>();
  const changes: CsvRowChange[] = [];

  let toCreate = 0;
  let toUpdate = 0;
  let unchanged = 0;

  const dataRows = parsed.rows.slice(1);
  for (let i = 0; i < dataRows.length; i++) {
    const rowNum = i + 2;
    const row = dataRows[i];
    const rowErrorsStart = errors.length;

    const rawId = getCell(row, headers, "id").value.trim();
    if (!SAFE_ID_REGEX.test(rawId)) {
      errors.push({
        row: rowNum,
        field: "id",
        message: "ID должен содержать 2–80 символов (латиница, цифры, _ или -).",
      });
      continue;
    }
    if (seenIds.has(rawId)) {
      errors.push({
        row: rowNum,
        field: "id",
        message: `Дубликат ID «${rawId}» внутри CSV-файла.`,
      });
      continue;
    }
    seenIds.add(rawId);

    const prev = existingById.get(rawId);

    const title = cleanText(getCell(row, headers, "title").value, 180);
    if (title.length < 2) {
      errors.push({
        row: rowNum,
        field: "title",
        message: "Название товара должно содержать минимум 2 символа.",
      });
    }

    const rawCategory = getCell(row, headers, "category").value.trim();
    if (!VALID_PRODUCT_CATEGORIES.has(rawCategory as ProductCategory)) {
      errors.push({
        row: rowNum,
        field: "category",
        message: `Недопустимая категория «${rawCategory}». Доступно: ${Array.from(VALID_PRODUCT_CATEGORIES).join(", ")}.`,
      });
    }
    const category = rawCategory as ProductCategory;

    const shortLabelCell = getCell(row, headers, "shortLabel");
    const shortLabel = shortLabelCell.present
      ? cleanText(shortLabelCell.value, 80) || prev?.shortLabel || title.slice(0, 32)
      : prev?.shortLabel || title.slice(0, 32);

    const priceDisplayCell = getCell(row, headers, "priceDisplay");
    const priceDisplay = priceDisplayCell.present
      ? cleanText(priceDisplayCell.value, 80)
      : (prev?.priceDisplay ?? "");
    if (!priceDisplay) {
      errors.push({
        row: rowNum,
        field: "priceDisplay",
        message: "Укажите отображаемую цену (priceDisplay), например «от 350 ₽».",
      });
    }

    let stockQty: number | null | undefined = prev?.stockQty;
    const stockQtyCell = getCell(row, headers, "stockQty");
    if (stockQtyCell.present) {
      const trimmedQty = stockQtyCell.value.trim();
      if (trimmedQty === "") {
        stockQty = prev ? prev.stockQty : undefined;
      } else if (trimmedQty.toLowerCase() === "null") {
        stockQty = null;
      } else {
        const parsedQty = parseIntegerCell(trimmedQty, 0, 9999);
        if (parsedQty === null) {
          errors.push({
            row: rowNum,
            field: "stockQty",
            message: "Остаток (stockQty) должен быть целым числом от 0 до 9999 или пустым.",
          });
        } else {
          stockQty = parsedQty;
        }
      }
    }

    let inStock = prev?.inStock ?? true;
    const inStockCell = getCell(row, headers, "inStock");
    if (inStockCell.present && inStockCell.value.trim() !== "") {
      const parsedBool = parseBooleanCell(inStockCell.value);
      if (parsedBool === null) {
        errors.push({
          row: rowNum,
          field: "inStock",
          message: "Поле inStock принимает true/false, 1/0 или да/нет.",
        });
      } else {
        inStock = parsedBool;
      }
    }
    if (stockQty === 0) {
      inStock = false;
    }

    const badgeCell = getCell(row, headers, "badge");
    const badge = badgeCell.present
      ? cleanText(badgeCell.value, 60) || null
      : (prev?.badge ?? null);

    const descCell = getCell(row, headers, "description");
    const description = descCell.present
      ? cleanText(descCell.value, 500)
      : (prev?.description ?? "");

    let imageUrl = prev?.imageUrl ?? "";
    const imageUrlCell = getCell(row, headers, "imageUrl");
    if (imageUrlCell.present && imageUrlCell.value.trim() !== "") {
      const urlCheck = cleanUrl(imageUrlCell.value);
      if (!urlCheck.ok) {
        errors.push({
          row: rowNum,
          field: "imageUrl",
          message: "Недопустимый URL изображения (разрешены http/https или относительный путь /...).",
        });
      } else {
        imageUrl = urlCheck.url;
      }
    }

    let variants = prev?.variants;
    const variantsCell = getCell(row, headers, "variantsJson");
    if (variantsCell.present) {
      const vCheck = parseVariantsJsonCell(variantsCell.value);
      if (!vCheck.ok) {
        errors.push({ row: rowNum, field: "variantsJson", message: vCheck.error });
      } else if (variantsCell.value.trim() !== "") {
        variants = vCheck.value;
      } else if (!prev) {
        variants = undefined;
      }
    }

    if (errors.length > rowErrorsStart) continue;

    const item: ProductItem = {
      id: rawId,
      title,
      shortLabel,
      category,
      priceDisplay,
      inStock,
      ...(stockQty !== undefined ? { stockQty } : {}),
      description,
      ...(variants && variants.length > 0 ? { variants } : {}),
      badge,
      imageUrl,
    };

    if (!prev) {
      createdItems.push(item);
      toCreate += 1;
      changes.push({ id: item.id, title: item.title, action: "create", changedFields: ["new"] });
    } else {
      const changedFields = diffFields(prev, item, [
        "title",
        "shortLabel",
        "category",
        "priceDisplay",
        "inStock",
        "stockQty",
        "badge",
        "description",
        "imageUrl",
        "variants",
      ]);
      if (changedFields.length > 0) {
        updatedById.set(item.id, item);
        toUpdate += 1;
        changes.push({ id: item.id, title: item.title, action: "update", changedFields });
      } else {
        unchanged += 1;
        changes.push({ id: item.id, title: item.title, action: "unchanged", changedFields: [] });
      }
    }
  }

  const mergedItems = [
    ...existingProducts.map((p) => updatedById.get(p.id) ?? p),
    ...createdItems,
  ];

  return {
    ok: errors.length === 0,
    type: "products",
    totalRows: dataRows.length,
    delimiter: parsed.delimiter,
    summary: { toCreate, toUpdate, unchanged, errorCount: errors.length },
    changes,
    errors,
    mergedItems,
  };
}

/**
 * Parses and strictly validates a services CSV file against existing studio services.
 * Performs upsert by `id`: unmentioned existing services remain untouched.
 */
export function parseServicesCsv(
  csvText: string,
  existingServices: ServiceItem[]
): CsvImportPreview<ServiceItem> {
  const parsed = parseRfc4180Csv(csvText, CSV_MAX_ROWS);
  if (!parsed.ok) {
    return {
      ok: false,
      type: "services",
      totalRows: 0,
      delimiter: ",",
      summary: { toCreate: 0, toUpdate: 0, unchanged: 0, errorCount: 1 },
      changes: [],
      errors: [{ row: 1, field: "file", message: parsed.error }],
      mergedItems: existingServices,
    };
  }

  const headers = buildHeaderIndex(parsed.rows[0]);
  const errors: CsvValidationError[] = [];
  for (const requiredCol of ["id", "title", "category", "priceOrder"]) {
    if (!headers.has(requiredCol)) {
      errors.push({
        row: 1,
        field: requiredCol,
        message: `Отсутствует обязательный столбец «${requiredCol}».`,
      });
    }
  }
  if (errors.length > 0) {
    return {
      ok: false,
      type: "services",
      totalRows: parsed.rows.length - 1,
      delimiter: parsed.delimiter,
      summary: { toCreate: 0, toUpdate: 0, unchanged: 0, errorCount: errors.length },
      changes: [],
      errors,
      mergedItems: existingServices,
    };
  }

  const existingById = new Map(existingServices.map((s) => [s.id, s]));
  const updatedById = new Map<string, ServiceItem>();
  const createdItems: ServiceItem[] = [];
  const seenIds = new Set<string>();
  const changes: CsvRowChange[] = [];

  let toCreate = 0;
  let toUpdate = 0;
  let unchanged = 0;

  const dataRows = parsed.rows.slice(1);
  for (let i = 0; i < dataRows.length; i++) {
    const rowNum = i + 2;
    const row = dataRows[i];
    const rowErrorsStart = errors.length;

    const rawId = getCell(row, headers, "id").value.trim();
    if (!SAFE_ID_REGEX.test(rawId)) {
      errors.push({
        row: rowNum,
        field: "id",
        message: "ID должен содержать 2–80 символов (латиница, цифры, _ или -).",
      });
      continue;
    }
    if (seenIds.has(rawId)) {
      errors.push({
        row: rowNum,
        field: "id",
        message: `Дубликат ID «${rawId}» внутри CSV-файла.`,
      });
      continue;
    }
    seenIds.add(rawId);

    const prev = existingById.get(rawId);

    const title = cleanText(getCell(row, headers, "title").value, 180);
    if (title.length < 2) {
      errors.push({
        row: rowNum,
        field: "title",
        message: "Название услуги должно содержать минимум 2 символа.",
      });
    }

    const rawCategory = getCell(row, headers, "category").value.trim();
    if (!VALID_SERVICE_CATEGORIES.has(rawCategory as ServiceCategory)) {
      errors.push({
        row: rowNum,
        field: "category",
        message: `Недопустимая категория «${rawCategory}». Доступно: ${Array.from(VALID_SERVICE_CATEGORIES).join(", ")}.`,
      });
    }
    const category = rawCategory as ServiceCategory;

    const priceOrder = parseIntegerCell(
      getCell(row, headers, "priceOrder").value,
      0,
      500_000
    );
    if (priceOrder === null) {
      errors.push({
        row: rowNum,
        field: "priceOrder",
        message: "Цена на заказ (priceOrder) должна быть целым числом от 0 до 500000.",
      });
    }

    let priceStock: number | null = prev?.priceStock ?? null;
    const priceStockCell = getCell(row, headers, "priceStock");
    if (priceStockCell.present) {
      const trimmedStock = priceStockCell.value.trim();
      if (trimmedStock === "" || trimmedStock.toLowerCase() === "null") {
        priceStock = null;
      } else {
        const parsedStock = parseIntegerCell(trimmedStock, 0, 500_000);
        if (parsedStock === null) {
          errors.push({
            row: rowNum,
            field: "priceStock",
            message: "Цена из наличия (priceStock) должна быть целым числом от 0 до 500000 или пустой.",
          });
        } else {
          priceStock = parsedStock;
        }
      }
    }

    const shortLabelCell = getCell(row, headers, "shortLabel");
    const shortLabel = shortLabelCell.present
      ? cleanText(shortLabelCell.value, 80) || prev?.shortLabel || title.slice(0, 32)
      : prev?.shortLabel || title.slice(0, 32);

    const priceDisplayCell = getCell(row, headers, "priceDisplay");
    const priceDisplay = priceDisplayCell.present
      ? cleanText(priceDisplayCell.value, 120) ||
        formatServicePriceDisplay(priceOrder ?? 0, priceStock)
      : prev?.priceDisplay || formatServicePriceDisplay(priceOrder ?? 0, priceStock);

    const turnaroundCell = getCell(row, headers, "turnaround");
    const turnaround = turnaroundCell.present
      ? cleanText(turnaroundCell.value, 80) || prev?.turnaround || "От 1 часа"
      : prev?.turnaround || "От 1 часа";

    const badgeCell = getCell(row, headers, "badge");
    const badge = badgeCell.present
      ? cleanText(badgeCell.value, 60) || null
      : (prev?.badge ?? null);

    let featured = prev?.featured ?? false;
    const featuredCell = getCell(row, headers, "featured");
    if (featuredCell.present && featuredCell.value.trim() !== "") {
      const b = parseBooleanCell(featuredCell.value);
      if (b === null) {
        errors.push({ row: rowNum, field: "featured", message: "featured принимает true/false, 1/0 или да/нет." });
      } else {
        featured = b;
      }
    }

    let active = prev?.active ?? true;
    const activeCell = getCell(row, headers, "active");
    if (activeCell.present && activeCell.value.trim() !== "") {
      const b = parseBooleanCell(activeCell.value);
      if (b === null) {
        errors.push({ row: rowNum, field: "active", message: "active принимает true/false, 1/0 или да/нет." });
      } else {
        active = b;
      }
    }

    let wholesaleEligible = prev?.wholesaleEligible ?? false;
    const wholesaleCell = getCell(row, headers, "wholesaleEligible");
    if (wholesaleCell.present && wholesaleCell.value.trim() !== "") {
      const b = parseBooleanCell(wholesaleCell.value);
      if (b === null) {
        errors.push({ row: rowNum, field: "wholesaleEligible", message: "wholesaleEligible принимает true/false, 1/0 или да/нет." });
      } else {
        wholesaleEligible = b;
      }
    }

    const mockupCell = getCell(row, headers, "mockupType");
    const mockupType = mockupCell.present
      ? cleanText(mockupCell.value, 40) || prev?.mockupType || "mug"
      : prev?.mockupType || "mug";

    const descCell = getCell(row, headers, "description");
    const description = descCell.present
      ? cleanText(descCell.value, 500)
      : (prev?.description ?? "");

    let imageUrl = prev?.imageUrl ?? "";
    const imageUrlCell = getCell(row, headers, "imageUrl");
    if (imageUrlCell.present && imageUrlCell.value.trim() !== "") {
      const urlCheck = cleanUrl(imageUrlCell.value);
      if (!urlCheck.ok) {
        errors.push({
          row: rowNum,
          field: "imageUrl",
          message: "Недопустимый URL изображения (разрешены http/https или относительный путь /...).",
        });
      } else {
        imageUrl = urlCheck.url;
      }
    }

    let specs: ServiceSpec[] = prev?.specs ?? [];
    const specsCell = getCell(row, headers, "specsJson");
    if (specsCell.present && specsCell.value.trim() !== "") {
      const sCheck = parseSpecsJsonCell(specsCell.value);
      if (!sCheck.ok) {
        errors.push({ row: rowNum, field: "specsJson", message: sCheck.error });
      } else {
        specs = sCheck.value;
      }
    }

    let variants = prev?.variants;
    const variantsCell = getCell(row, headers, "variantsJson");
    if (variantsCell.present) {
      const vCheck = parseVariantsJsonCell(variantsCell.value);
      if (!vCheck.ok) {
        errors.push({ row: rowNum, field: "variantsJson", message: vCheck.error });
      } else if (variantsCell.value.trim() !== "") {
        variants = vCheck.value;
      } else if (!prev) {
        variants = undefined;
      }
    }

    if (errors.length > rowErrorsStart || priceOrder === null) continue;

    const item: ServiceItem = {
      id: rawId,
      title,
      shortLabel,
      category,
      priceOrder,
      priceStock,
      priceDisplay,
      turnaround,
      description,
      specs,
      ...(variants && variants.length > 0 ? { variants } : {}),
      badge,
      featured,
      active,
      wholesaleEligible,
      mockupType,
      imageUrl,
    };

    if (!prev) {
      createdItems.push(item);
      toCreate += 1;
      changes.push({ id: item.id, title: item.title, action: "create", changedFields: ["new"] });
    } else {
      const changedFields = diffFields(prev, item, [
        "title",
        "shortLabel",
        "category",
        "priceOrder",
        "priceStock",
        "priceDisplay",
        "turnaround",
        "description",
        "specs",
        "variants",
        "badge",
        "featured",
        "active",
        "wholesaleEligible",
        "mockupType",
        "imageUrl",
      ]);
      if (changedFields.length > 0) {
        updatedById.set(item.id, item);
        toUpdate += 1;
        changes.push({ id: item.id, title: item.title, action: "update", changedFields });
      } else {
        unchanged += 1;
        changes.push({ id: item.id, title: item.title, action: "unchanged", changedFields: [] });
      }
    }
  }

  const mergedItems = [
    ...existingServices.map((s) => updatedById.get(s.id) ?? s),
    ...createdItems,
  ];

  return {
    ok: errors.length === 0,
    type: "services",
    totalRows: dataRows.length,
    delimiter: parsed.delimiter,
    summary: { toCreate, toUpdate, unchanged, errorCount: errors.length },
    changes,
    errors,
    mergedItems,
  };
}
