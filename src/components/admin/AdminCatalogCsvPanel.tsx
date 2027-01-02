"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import type { ProductItem, ServiceItem } from "@/types/cms";

interface CsvErrorRow {
  row: number;
  field: string;
  message: string;
}

interface CsvChangeRow {
  id: string;
  title: string;
  action: "create" | "update" | "unchanged";
  changedFields: string[];
}

interface CsvSummary {
  toCreate: number;
  toUpdate: number;
  unchanged: number;
  errorCount: number;
}

interface PreviewState {
  ok: boolean;
  csvText: string;
  fileName: string;
  totalRows: number;
  summary: CsvSummary;
  changes: CsvChangeRow[];
  errors: CsvErrorRow[];
}

interface AdminCatalogCsvPanelProps {
  type: "products" | "services";
  onImported: (items: ProductItem[] | ServiceItem[]) => void;
}

const ACTION_BADGES: Record<
  CsvChangeRow["action"],
  { label: string; cls: string }
> = {
  create: {
    label: "Создастся",
    cls: "border-emerald-200 bg-emerald-50 text-[#0F766E]",
  },
  update: {
    label: "Обновится",
    cls: "border-amber-200 bg-amber-50 text-amber-900",
  },
  unchanged: {
    label: "Без изменений",
    cls: "border-slate-200 bg-slate-100 text-slate-600",
  },
};

/**
 * Bulk CSV export & validated dry-run upsert import panel for admin catalog tabs.
 * Uses UTF-8 BOM for Russian Excel compatibility and neutralizes formula injection server-side.
 */
export function AdminCatalogCsvPanel({
  type,
  onImported,
}: AdminCatalogCsvPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const label = type === "products" ? "товаров" : "услуг";

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    setPreview(null);

    if (file.size > 1024 * 1024) {
      setNotice({
        type: "error",
        text: "Файл CSV превышает максимальный размер 1 МБ.",
      });
      return;
    }

    setBusy(true);
    try {
      const csvText = await file.text();
      const res = await fetch("/api/admin/catalog-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, csv: csvText, dryRun: true }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        totalRows?: number;
        summary?: CsvSummary;
        changes?: CsvChangeRow[];
        errors?: CsvErrorRow[];
        error?: string;
      };

      if (!res.ok || !payload.summary) {
        setNotice({
          type: "error",
          text: payload.error || "Не удалось проверить CSV-файл.",
        });
        return;
      }

      setPreview({
        ok: Boolean(payload.ok),
        csvText,
        fileName: file.name,
        totalRows: payload.totalRows ?? 0,
        summary: payload.summary,
        changes: payload.changes ?? [],
        errors: payload.errors ?? [],
      });
    } catch {
      setNotice({
        type: "error",
        text: "Сетевая ошибка при проверке CSV-файла.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmImport() {
    if (!preview || !preview.ok) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/catalog-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, csv: preview.csvText, dryRun: false }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        summary?: CsvSummary;
        items?: ProductItem[] | ServiceItem[];
        error?: string;
      };

      if (!res.ok || !payload.ok || !payload.items) {
        setNotice({
          type: "error",
          text: payload.error || "Ошибка сохранения импорта CSV.",
        });
        return;
      }

      onImported(payload.items);
      const s = payload.summary ?? preview.summary;
      setNotice({
        type: "success",
        text: `Импорт выполнен: создано ${s.toCreate}, обновлено ${s.toUpdate}, без изменений ${s.unchanged}.`,
      });
      setPreview(null);
    } catch {
      setNotice({
        type: "error",
        text: "Сетевая ошибка при импорте CSV в SQLite.",
      });
    } finally {
      setBusy(false);
    }
  }

  const actionableChanges =
    preview?.changes.filter((c) => c.action !== "unchanged") ?? [];

  return (
    <div className="rounded-2xl border border-[#E7E0D6] bg-white p-4 space-y-3 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Массовый CSV-импорт / экспорт {label}
            </h3>
            <p className="text-xs text-[#475569]">
              UTF-8 с BOM для Excel (разделители «,» и «;»). Импорт обновляет
              позиции по <code className="font-mono-num">id</code> с предпросмотром
              и защитой от формул.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/admin/catalog-csv?type=${type}`}
            download
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-xs font-bold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>Скачать CSV</span>
          </a>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            aria-label={`Выбрать CSV-файл для импорта ${label}`}
            onChange={(e) => {
              const file = e.target.files?.[0];
              void handleFileChange(file);
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 text-xs font-bold text-white hover:bg-[#E11D48] disabled:opacity-50"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>{busy ? "Проверка..." : "Загрузить CSV"}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-950"
              : "border-rose-200 bg-rose-50 text-rose-950"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#E11D48]" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {preview && (
        <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#0F172A] break-all">
              Предпросмотр: {preview.fileName} ({preview.totalRows} стр.)
            </div>
            <button
              type="button"
              onClick={() => setPreview(null)}
              aria-label="Закрыть предпросмотр CSV"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E7E0D6] bg-white px-2.5 text-xs font-bold text-[#475569] hover:text-[#0F172A]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Отмена</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[#0F766E]">
              Создастся: {preview.summary.toCreate}
            </span>
            <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-900">
              Обновится: {preview.summary.toUpdate}
            </span>
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-600">
              Без изменений: {preview.summary.unchanged}
            </span>
            {preview.summary.errorCount > 0 && (
              <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[#E11D48]">
                Ошибок: {preview.summary.errorCount}
              </span>
            )}
          </div>

          {preview.errors.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-white p-3 space-y-1.5">
              <div className="text-xs font-bold text-[#E11D48]">
                Исправьте ошибки в файле (импорт заблокирован до исправления):
              </div>
              <ul className="max-h-40 overflow-y-auto space-y-1 text-xs text-rose-950">
                {preview.errors.slice(0, 30).map((err, idx) => (
                  <li key={`${err.row}-${err.field}-${idx}`}>
                    <strong className="font-mono-num">Стр. {err.row}</strong> [
                    <code className="font-mono-num">{err.field}</code>]:{" "}
                    {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {actionableChanges.length > 0 && (
            <div className="max-h-44 overflow-y-auto rounded-xl border border-[#E7E0D6] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E7E0D6] bg-[#FAF7F2] text-[#475569]">
                  <tr>
                    <th className="px-3 py-2 font-bold">ID</th>
                    <th className="px-3 py-2 font-bold">Название</th>
                    <th className="px-3 py-2 font-bold">Действие</th>
                    <th className="px-3 py-2 font-bold">Поля</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E0D6]">
                  {actionableChanges.slice(0, 25).map((ch) => {
                    const badge = ACTION_BADGES[ch.action];
                    return (
                      <tr key={ch.id}>
                        <td className="px-3 py-1.5 font-mono-num text-[#475569]">
                          {ch.id}
                        </td>
                        <td className="px-3 py-1.5 font-semibold text-[#0F172A]">
                          {ch.title}
                        </td>
                        <td className="px-3 py-1.5">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 font-mono-num text-[11px] text-[#64748B]">
                          {ch.changedFields.join(", ")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={
                busy ||
                !preview.ok ||
                (preview.summary.toCreate === 0 &&
                  preview.summary.toUpdate === 0)
              }
              onClick={() => void handleConfirmImport()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white hover:bg-[#0D9488] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {busy
                  ? "Сохраняем..."
                  : `Применить в SQLite (+${preview.summary.toCreate} / ~${preview.summary.toUpdate})`}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
