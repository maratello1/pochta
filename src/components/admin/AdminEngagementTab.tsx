"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import type { AdminRole, ItemQuestion, ItemReview } from "@/types/cms";

interface AdminEngagementTabProps {
  actorRole: AdminRole;
}

const MODERATION_STATUS_BADGE: Record<
  "pending" | "published" | "rejected",
  { label: string; cls: string }
> = {
  pending: {
    label: "На модерации",
    cls: "border-amber-200 bg-amber-50 text-amber-800",
  },
  published: {
    label: "Опубликовано",
    cls: "border-emerald-200 bg-emerald-50 text-[#0F766E]",
  },
  rejected: {
    label: "Отклонено",
    cls: "border-rose-200 bg-rose-50 text-[#E11D48]",
  },
};

/**
 * Staff moderation panel for buyer reviews (publish/reject/reply) and product/service Q&A answers.
 * RBAC matches /api/admin/engagement: owner & master moderate status; all staff can reply; owner deletes.
 */
export function AdminEngagementTab({ actorRole }: AdminEngagementTabProps) {
  const [subTab, setSubTab] = useState<"reviews" | "questions">("reviews");
  const [reviews, setReviews] = useState<ItemReview[]>([]);
  const [questions, setQuestions] = useState<ItemQuestion[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canModerateReviewStatus = actorRole === "owner" || actorRole === "master";
  const canDelete = actorRole === "owner";

  const loadEngagement = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/engagement", { cache: "no-store" });
      const payload = (await res.json()) as {
        ok?: boolean;
        reviews?: ItemReview[];
        questions?: ItemQuestion[];
        error?: string;
      };
      if (!res.ok) {
        setFeedback(payload.error || "Не удалось загрузить отзывы и вопросы.");
        return;
      }
      const nextReviews = payload.reviews ?? [];
      const nextQuestions = payload.questions ?? [];
      setReviews(nextReviews);
      setQuestions(nextQuestions);
      setReplyDrafts((prev) => {
        const next = { ...prev };
        for (const r of nextReviews) {
          if (next[r.id] === undefined) next[r.id] = r.adminReply ?? "";
        }
        return next;
      });
      setAnswerDrafts((prev) => {
        const next = { ...prev };
        for (const q of nextQuestions) {
          if (next[q.id] === undefined) next[q.id] = q.answer ?? "";
        }
        return next;
      });
    } catch {
      setFeedback("Сетевая ошибка при загрузке отзывов и вопросов.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/engagement", { cache: "no-store" })
      .then((res) =>
        res.json().then((payload: {
          ok?: boolean;
          reviews?: ItemReview[];
          questions?: ItemQuestion[];
          error?: string;
        }) => ({ ok: res.ok, payload }))
      )
      .then(({ ok, payload }) => {
        if (!active) return;
        if (!ok) {
          setFeedback(payload.error || "Не удалось загрузить отзывы и вопросы.");
          return;
        }
        const nextReviews = payload.reviews ?? [];
        const nextQuestions = payload.questions ?? [];
        setReviews(nextReviews);
        setQuestions(nextQuestions);
        setReplyDrafts((prev) => {
          const next = { ...prev };
          for (const r of nextReviews) {
            if (next[r.id] === undefined) next[r.id] = r.adminReply ?? "";
          }
          return next;
        });
        setAnswerDrafts((prev) => {
          const next = { ...prev };
          for (const q of nextQuestions) {
            if (next[q.id] === undefined) next[q.id] = q.answer ?? "";
          }
          return next;
        });
      })
      .catch(() => {
        if (active) {
          setFeedback("Сетевая ошибка при загрузке отзывов и вопросов.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleReviewPatch(
    id: string,
    patch: { status?: "pending" | "published" | "rejected"; adminReply?: string }
  ) {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/engagement", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "review", id, ...patch }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        review?: ItemReview;
        error?: string;
      };
      if (!res.ok || !payload.review) {
        setFeedback(payload.error || "Не удалось обновить отзыв.");
        return;
      }
      setReviews((prev) => prev.map((r) => (r.id === id ? payload.review! : r)));
      setFeedback("Отзыв обновлён и сохранён.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuestionPatch(
    id: string,
    patch: { answer?: string; status?: "pending" | "published" | "rejected" }
  ) {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/engagement", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "question", id, ...patch }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        question?: ItemQuestion;
        error?: string;
      };
      if (!res.ok || !payload.question) {
        setFeedback(payload.error || "Не удалось сохранить ответ на вопрос.");
        return;
      }
      setQuestions((prev) =>
        prev.map((q) => (q.id === id ? payload.question! : q))
      );
      setFeedback("Ответ на вопрос опубликован.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(type: "review" | "question", id: string) {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/engagement?type=${type}&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        setFeedback("Удаление доступно только владельцу студии.");
        return;
      }
      if (type === "review") {
        setReviews((prev) => prev.filter((r) => r.id !== id));
      } else {
        setQuestions((prev) => prev.filter((q) => q.id !== id));
      }
      setFeedback("Запись удалена из SQLite.");
    } finally {
      setBusyId(null);
    }
  }

  const pendingReviewsCount = reviews.filter((r) => r.status === "pending").length;
  const unansweredQuestionsCount = questions.filter((q) => !q.answer).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-sm">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A] inline-flex items-center gap-2">
            <MessageSquareText className="h-5 w-5 text-[#E11D48]" />
            <span>Модерация отзывов и Q&A</span>
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Отзывы клиентов с подтверждённой покупкой публикуются автоматически, а
            новые вопросы ждут официального ответа студии.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadEngagement()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 text-xs font-bold text-[#0F172A] hover:border-[#0F766E] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span>Обновить</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab("reviews")}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-bold ${
            subTab === "reviews"
              ? "bg-[#0F172A] text-white"
              : "border border-[#E7E0D6] bg-white text-[#475569] hover:border-[#0F766E]"
          }`}
        >
          <span>Отзывы ({reviews.length})</span>
          {pendingReviewsCount > 0 && (
            <span className="rounded-full bg-[#E11D48] px-2 py-0.5 text-[11px] font-extrabold text-white">
              {pendingReviewsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab("questions")}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-bold ${
            subTab === "questions"
              ? "bg-[#0F172A] text-white"
              : "border border-[#E7E0D6] bg-white text-[#475569] hover:border-[#0F766E]"
          }`}
        >
          <span>Вопросы покупателей ({questions.length})</span>
          {unansweredQuestionsCount > 0 && (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-extrabold text-white">
              {unansweredQuestionsCount}
            </span>
          )}
        </button>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-[#0F766E]/30 bg-emerald-50 px-4 py-3 text-xs font-bold text-[#0F766E]">
          {feedback}
        </div>
      )}

      {subTab === "reviews" ? (
        reviews.length === 0 ? (
          <div className="rounded-3xl border border-[#E7E0D6] bg-white p-8 text-center text-sm text-[#64748B]">
            Отзывов по карточкам товаров и услуг пока нет.
          </div>
        ) : (
          <div className="space-y-4">
            {reviews.map((rev) => {
              const badge = MODERATION_STATUS_BADGE[rev.status];
              return (
                <article
                  key={rev.id}
                  className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-extrabold text-[#0F172A]">
                        {rev.authorName}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-mono-num text-xs font-extrabold text-[#F59E0B]">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        <span>{rev.rating}/5</span>
                      </span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#0F766E]">
                          <ShieldCheck className="h-3 w-3" />
                          <span>Покупка подтверждена</span>
                        </span>
                      )}
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <span className="font-mono-num text-[11px] text-[#64748B]">
                      {rev.targetKind}:{rev.targetId} · {rev.createdAt.slice(0, 10)}
                    </span>
                  </div>

                  <p className="text-sm text-[#0F172A] break-words">{rev.text}</p>
                  {(rev.pros || rev.cons) && (
                    <div className="flex flex-wrap gap-3 text-xs text-[#475569]">
                      {rev.pros && (
                        <span>
                          <strong className="text-[#0F766E]">Плюсы:</strong> {rev.pros}
                        </span>
                      )}
                      {rev.cons && (
                        <span>
                          <strong className="text-[#E11D48]">Минусы:</strong> {rev.cons}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end border-t border-dashed border-[#E7E0D6] pt-3">
                    <label className="flex-1 space-y-1 text-xs font-bold text-[#475569]">
                      <span>Официальный ответ студии:</span>
                      <textarea
                        rows={2}
                        maxLength={400}
                        value={replyDrafts[rev.id] ?? ""}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [rev.id]: e.target.value,
                          }))
                        }
                        placeholder="Поблагодарите клиента или уточните детали..."
                        className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === rev.id}
                        onClick={() =>
                          void handleReviewPatch(rev.id, {
                            adminReply: replyDrafts[rev.id] ?? "",
                          })
                        }
                        className="min-h-[44px] rounded-xl bg-[#0F172A] px-3.5 text-xs font-bold text-white hover:bg-[#0F766E] disabled:opacity-50"
                      >
                        Сохранить ответ
                      </button>
                      {canModerateReviewStatus && rev.status !== "published" && (
                        <button
                          type="button"
                          disabled={busyId === rev.id}
                          onClick={() =>
                            void handleReviewPatch(rev.id, { status: "published" })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#0F766E] px-3.5 text-xs font-bold text-white hover:bg-[#0D9488] disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Опубликовать</span>
                        </button>
                      )}
                      {canModerateReviewStatus && rev.status !== "rejected" && (
                        <button
                          type="button"
                          disabled={busyId === rev.id}
                          onClick={() =>
                            void handleReviewPatch(rev.id, { status: "rejected" })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Отклонить</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          disabled={busyId === rev.id}
                          onClick={() => void handleDelete("review", rev.id)}
                          aria-label={`Удалить отзыв ${rev.id}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-white text-[#E11D48] hover:bg-[#E11D48] hover:text-white disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : questions.length === 0 ? (
        <div className="rounded-3xl border border-[#E7E0D6] bg-white p-8 text-center text-sm text-[#64748B]">
          Вопросов по товарам и услугам пока нет.
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q) => {
            const badge = MODERATION_STATUS_BADGE[q.status];
            return (
              <article
                key={q.id}
                className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-extrabold text-[#0F172A]">
                      {q.authorName}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#64748B]">
                    {q.targetKind}:{q.targetId} · {q.createdAt.slice(0, 10)}
                  </span>
                </div>

                <p className="text-sm font-semibold text-[#0F172A] break-words">
                  {q.question}
                </p>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end border-t border-dashed border-[#E7E0D6] pt-3">
                  <label className="flex-1 space-y-1 text-xs font-bold text-[#475569]">
                    <span>Ответ студии (будет опубликован в карточке):</span>
                    <textarea
                      rows={2}
                      maxLength={600}
                      value={answerDrafts[q.id] ?? ""}
                      onChange={(e) =>
                        setAnswerDrafts((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="Напишите точный ответ по срокам, материалам или наличию..."
                      className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={
                        busyId === q.id || !(answerDrafts[q.id] ?? "").trim()
                      }
                      onClick={() =>
                        void handleQuestionPatch(q.id, {
                          answer: answerDrafts[q.id] ?? "",
                          status: "published",
                        })
                      }
                      className="min-h-[44px] rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white hover:bg-[#0D9488] disabled:opacity-50"
                    >
                      Опубликовать ответ
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        disabled={busyId === q.id}
                        onClick={() => void handleDelete("question", q.id)}
                        aria-label={`Удалить вопрос ${q.id}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-white text-[#E11D48] hover:bg-[#E11D48] hover:text-white disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
