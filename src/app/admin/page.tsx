import type { Metadata } from "next";
import { cookies } from "next/headers";
import { readStoreDb } from "@/lib/db";
import {
  ADMIN_COOKIE_NAME,
  getAdminSessionActor,
  redactDbForActor,
} from "@/lib/security";
import { isTelegramHookConfigured } from "@/lib/telegram";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Вход в систему управления — Почта Радости",
  description: "Закрытый раздел управления каталогом и заявками.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

/**
 * Server Component enforcing server-side HMAC session verification before
 * hydrating any CMS data, staff role, or customer orders into the admin HTML payload.
 */
export default async function AdminPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const actor = getAdminSessionActor(token);
  const isAuthenticated = actor !== null;

  const rawDb = isAuthenticated ? await readStoreDb() : null;
  const db = rawDb && actor ? redactDbForActor(rawDb, actor) : null;

  return (
    <AdminDashboardClient
      initialDb={db}
      initialAuthenticated={isAuthenticated}
      initialActor={actor}
      telegramConfigured={isTelegramHookConfigured()}
    />
  );
}
