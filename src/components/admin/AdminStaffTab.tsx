"use client";

import React, { useEffect, useState } from "react";
import {
  KeyRound,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react";
import type { AdminRole, StaffMember } from "@/types/cms";

const ROLE_LABELS: Record<AdminRole, string> = {
  owner: "Владелец студии",
  master: "Мастер печати",
  cashier: "Кассир зала",
};

const ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  owner: "Полный доступ: заявки, каталог, сотрудники, настройки 152-ФЗ, промокоды, бэкапы SQLite и удаление.",
  master: "Заказы (смена статусов и наряды), загрузка 300 DPI исходников, услуги печати и портфолио.",
  cashier: "Заказы (выдача и отметка статусов) и остатки/цены готовых товаров в зале.",
};

const ROLE_BADGES: Record<AdminRole, string> = {
  owner: "border-rose-200 bg-rose-50 text-[#E11D48]",
  master: "border-sky-200 bg-sky-50 text-[#0284C7]",
  cashier: "border-emerald-200 bg-emerald-50 text-[#0F766E]",
};

/**
 * Owner-only staff RBAC management tab creating/toggling/deleting studio logins in SQLite,
 * plus rotating the primary studio owner's password with immediate old-session invalidation.
 */
export function AdminStaffTab({
  canRotateOwnerPassword = true,
}: {
  canRotateOwnerPassword?: boolean;
}) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [login, setLogin] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<AdminRole>("master");
  const [password, setPassword] = useState("");

  const [currentOwnerPassword, setCurrentOwnerPassword] = useState("");
  const [newOwnerPassword, setNewOwnerPassword] = useState("");
  const [confirmOwnerPassword, setConfirmOwnerPassword] = useState("");
  const [rotatingPw, setRotatingPw] = useState(false);
  const [pwNotice, setPwNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/staff", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { ok?: boolean; staff?: StaffMember[] } | null) => {
        if (!cancelled && payload?.ok && Array.isArray(payload.staff)) {
          setStaff(payload.staff);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login: login.trim().toLowerCase(),
          name: name.trim(),
          role,
          password,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        member?: StaffMember;
        error?: string;
      };
      if (!res.ok || !payload.member) {
        setNotice({
          type: "error",
          text: payload.error || "Не удалось добавить сотрудника.",
        });
        return;
      }
      setStaff((prev) => [payload.member!, ...prev]);
      setLogin("");
      setName("");
      setPassword("");
      setRole("master");
      setNotice({
        type: "success",
        text: `Сотрудник «${payload.member.name}» (@${payload.member.login}) добавлен с ролью ${ROLE_LABELS[payload.member.role]}.`,
      });
    } catch {
      setNotice({ type: "error", text: "Сетевая ошибка при создании сотрудника." });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(member: StaffMember) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: member.id, active: !member.active }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        member?: StaffMember;
        error?: string;
      };
      if (!res.ok || !payload.member) {
        setNotice({
          type: "error",
          text: payload.error || "Не удалось обновить статус доступа.",
        });
        return;
      }
      setStaff((prev) =>
        prev.map((item) => (item.id === member.id ? payload.member! : item))
      );
      setNotice({
        type: "success",
        text: payload.member.active
          ? `Доступ для @${payload.member.login} включён.`
          : `Доступ для @${payload.member.login} приостановлен.`,
      });
    } catch {
      setNotice({ type: "error", text: "Сетевая ошибка при обновлении статуса." });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(member: StaffMember) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/staff?id=${encodeURIComponent(member.id)}`,
        { method: "DELETE" }
      );
      const payload = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !payload.ok) {
        setNotice({
          type: "error",
          text: payload.error || "Не удалось удалить сотрудника.",
        });
        return;
      }
      setStaff((prev) => prev.filter((item) => item.id !== member.id));
      setNotice({
        type: "success",
        text: `Учётная запись @${member.login} удалена из SQLite.`,
      });
    } catch {
      setNotice({ type: "error", text: "Сетевая ошибка при удалении сотрудника." });
    } finally {
      setBusy(false);
    }
  }

  async function handleRotateOwnerPassword(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setPwNotice(null);
    if (newOwnerPassword.length < 8) {
      setPwNotice({
        type: "error",
        text: "Новый пароль владельца должен содержать минимум 8 символов.",
      });
      return;
    }
    if (newOwnerPassword !== confirmOwnerPassword) {
      setPwNotice({
        type: "error",
        text: "Новый пароль и подтверждение не совпадают.",
      });
      return;
    }
    setRotatingPw(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: currentOwnerPassword,
          newPassword: newOwnerPassword,
        }),
      });
      const payload = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !payload.ok) {
        setPwNotice({
          type: "error",
          text: payload.error || "Не удалось обновить пароль владельца.",
        });
        return;
      }
      setCurrentOwnerPassword("");
      setNewOwnerPassword("");
      setConfirmOwnerPassword("");
      setPwNotice({
        type: "success",
        text: "Главный пароль владельца обновлён в SQLite (scrypt)! Все старые сессии на других устройствах отозваны.",
      });
    } catch {
      setPwNotice({
        type: "error",
        text: "Сетевая ошибка при смене пароля владельца.",
      });
    } finally {
      setRotatingPw(false);
    }
  }

  return (
    <div className="space-y-6">
      {canRotateOwnerPassword && (
        <section className="rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 border-b border-dashed border-[#E7E0D6] pb-3">
            <KeyRound className="h-5 w-5 shrink-0 text-[#E11D48]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
                Главный пароль владельца (<code className="font-mono-num">owner</code>)
              </h2>
              <p className="text-xs sm:text-sm text-[#475569]">
                Смена пароля сохраняет защищённый <code className="font-mono-num">scrypt</code>-хэш в SQLite и мгновенно аннулирует старые cookie-сессии на других устройствах.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleRotateOwnerPassword}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12"
          >
            <div className="lg:col-span-3">
              <label
                htmlFor="owner-current-password"
                className="mb-1 block text-xs font-bold text-[#0F172A]"
              >
                Текущий пароль *
              </label>
              <input
                id="owner-current-password"
                type="password"
                required
                value={currentOwnerPassword}
                onChange={(e) => setCurrentOwnerPassword(e.target.value)}
                placeholder="••••••••"
                className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="owner-new-password"
                className="mb-1 block text-xs font-bold text-[#0F172A]"
              >
                Новый пароль (от 8 симв.) *
              </label>
              <input
                id="owner-new-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={newOwnerPassword}
                onChange={(e) => setNewOwnerPassword(e.target.value)}
                placeholder="Минимум 8 символов"
                className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="owner-confirm-password"
                className="mb-1 block text-xs font-bold text-[#0F172A]"
              >
                Повторите новый пароль *
              </label>
              <input
                id="owner-confirm-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={confirmOwnerPassword}
                onChange={(e) => setConfirmOwnerPassword(e.target.value)}
                placeholder="Повторите пароль"
                className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-end lg:col-span-3">
              <button
                type="submit"
                disabled={rotatingPw}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#E11D48] disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{rotatingPw ? "Сохраняем..." : "Обновить пароль"}</span>
              </button>
            </div>
          </form>

          {pwNotice && (
            <div
              role="status"
              className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
                pwNotice.type === "success"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                  : "border-rose-300 bg-rose-50 text-rose-950"
              }`}
            >
              {pwNotice.text}
            </div>
          )}
        </section>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(["owner", "master", "cashier"] as AdminRole[]).map((roleKey) => (
          <div
            key={roleKey}
            className="rounded-2xl border border-[#E7E0D6] bg-white p-4 shadow-xs space-y-1.5"
          >
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${ROLE_BADGES[roleKey]}`}
            >
              <Shield className="h-3.5 w-3.5 shrink-0" />
              <span>{ROLE_LABELS[roleKey]}</span>
            </span>
            <p className="text-xs leading-relaxed text-[#475569]">
              {ROLE_DESCRIPTIONS[roleKey]}
            </p>
          </div>
        ))}
      </div>

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 border-b border-dashed border-[#E7E0D6] pb-3">
          <UserPlus className="h-5 w-5 shrink-0 text-[#0F766E]" />
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
              Добавить сотрудника студии
            </h2>
            <p className="text-xs sm:text-sm text-[#475569]">
              Пароли хэшируются в SQLite алгоритмом scrypt с индивидуальной солью. Главный вход <code className="font-mono-num">owner</code> остаётся всегда активным.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12"
        >
          <div className="lg:col-span-3">
            <label
              htmlFor="staff-login-input"
              className="mb-1 block text-xs font-bold text-[#0F172A]"
            >
              Логин (латиница) *
            </label>
            <input
              id="staff-login-input"
              type="text"
              required
              minLength={3}
              maxLength={32}
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="master_ali"
              className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm font-semibold text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="staff-name-input"
              className="mb-1 block text-xs font-bold text-[#0F172A]"
            >
              Имя сотрудника *
            </label>
            <input
              id="staff-name-input"
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Алина · Печать"
              className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="staff-role-select"
              className="mb-1 block text-xs font-bold text-[#0F172A]"
            >
              Роль доступа *
            </label>
            <select
              id="staff-role-select"
              value={role}
              onChange={(e) => setRole(e.target.value as AdminRole)}
              className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm font-semibold text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
            >
              <option value="master">Мастер печати</option>
              <option value="cashier">Кассир зала</option>
              <option value="owner">Совладелец</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="staff-password-input"
              className="mb-1 block text-xs font-bold text-[#0F172A]"
            >
              Пароль (от 6 симв.) *
            </label>
            <input
              id="staff-password-input"
              type="password"
              required
              minLength={6}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-end lg:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0D9488] disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              <span>Создать</span>
            </button>
          </div>
        </form>

        {notice && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
              notice.type === "success"
                ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                : "border-rose-300 bg-rose-50 text-rose-950"
            }`}
          >
            {notice.text}
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#0F172A]" />
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
              Аккаунты сотрудников ({staff.length})
            </h2>
          </div>
          <span className="rounded-full bg-[#FAF7F2] border border-[#E7E0D6] px-3 py-1 font-mono-num text-xs font-bold text-[#0F172A]">
            Системный вход: owner (активен всегда)
          </span>
        </div>

        {loading ? (
          <p className="text-sm text-[#64748B]">Загрузка списка сотрудников...</p>
        ) : staff.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] p-5 text-sm text-[#475569]">
            Дополнительные аккаунты пока не созданы. Сейчас вход в админ-панель работает только под главным паролем владельца.
          </div>
        ) : (
          <div className="space-y-3">
            {staff.map((member) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm sm:text-base font-extrabold text-[#0F172A]">
                      {member.name}
                    </span>
                    <span className="font-mono-num text-xs font-bold text-[#475569]">
                      @{member.login}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${ROLE_BADGES[member.role]}`}
                    >
                      {ROLE_LABELS[member.role]}
                    </span>
                    {!member.active && (
                      <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                        Отключён
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {ROLE_DESCRIPTIONS[member.role]}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleActive(member)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                      member.active
                        ? "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
                        : "border-emerald-300 bg-emerald-50 text-emerald-950 hover:bg-emerald-100"
                    }`}
                  >
                    {member.active ? (
                      <>
                        <UserX className="h-4 w-4 shrink-0" />
                        <span>Отключить</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-4 w-4 shrink-0" />
                        <span>Активировать</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(member)}
                    aria-label={`Удалить сотрудника ${member.login}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white"
                  >
                    <Trash2 className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">Удалить</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
