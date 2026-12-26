"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  HelpCircle,
  MessageSquare,
  Send,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { ItemQuestion, ItemRatingStats, ItemReview } from "@/types/cms";

interface ItemEngagementSectionProps {
  targetKind: "product" | "service";
  targetId: string;
  targetTitle: string;
  initialStats: ItemRatingStats;
  initialReviews: ItemReview[];
  initialQuestions: ItemQuestion[];
}

/**
 * Interactive Marketplace-style Reviews (with star histogram, pros/cons, verified purchase badge,
 * and studio reply) and Q&A section embedded on Product & Service PDPs.
 */
export function ItemEngagementSection({
  targetKind,
  targetId,
  targetTitle,
  initialStats,
  initialReviews,
  initialQuestions,
}: ItemEngagementSectionProps) {
  const [activeTab, setActiveTab] = useState<"reviews" | "questions">("reviews");
  const [stats, setStats] = useState<ItemRatingStats>(initialStats);
  const [reviews, setReviews] = useState<ItemReview[]>(initialReviews);
  const [questions, setQuestions] = useState<ItemQuestion[]>(initialQuestions);

  // Review form state
  const [revAuthor, setRevAuthor] = useState("");
  const [revRating, setRevRating] = useState(5);
  const [revPros, setRevPros] = useState("");
  const [revCons, setRevCons] = useState("");
  const [revText, setRevText] = useState("");
  const [revHp, setRevHp] = useState("");
  const [revSending, setRevSending] = useState(false);
  const [revFeedback, setRevFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Question form state
  const [qAuthor, setQAuthor] = useState("");
  const [qText, setQText] = useState("");
  const [qHp, setQHp] = useState("");
  const [qSending, setQSending] = useState(false);
  const [qFeedback, setQFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  async function refreshEngagement() {
    try {
      const res = await fetch(
        `/api/engagement?kind=${encodeURIComponent(targetKind)}&id=${encodeURIComponent(targetId)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        ratingStats?: ItemRatingStats;
        reviews?: ItemReview[];
        questions?: ItemQuestion[];
      };
      if (data.ok && data.ratingStats && data.reviews && data.questions) {
        setStats(data.ratingStats);
        setReviews(data.reviews);
        setQuestions(data.questions);
      }
    } catch {
      // Non-fatal refresh error
    }
  }

  async function handleSubmitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRevFeedback(null);
    setRevSending(true);
    try {
      const res = await fetch("/api/engagement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "review",
          targetKind,
          targetId,
          authorName: revAuthor,
          rating: revRating,
          pros: revPros,
          cons: revCons,
          text: revText,
          website_hp: revHp,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        publishedImmediately?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setRevFeedback({
          type: "err",
          text: payload.error || "Не удалось отправить отзыв.",
        });
        return;
      }

      setRevAuthor("");
      setRevRating(5);
      setRevPros("");
      setRevCons("");
      setRevText("");
      setRevFeedback({
        type: "ok",
        text:
          payload.message ||
          "Спасибо! Отзыв отправлен на модерацию и появится после проверки.",
      });
      if (payload.publishedImmediately) {
        await refreshEngagement();
      }
    } catch {
      setRevFeedback({
        type: "err",
        text: "Сетевая ошибка при отправке отзыва.",
      });
    } finally {
      setRevSending(false);
    }
  }

  async function handleSubmitQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQFeedback(null);
    setQSending(true);
    try {
      const res = await fetch("/api/engagement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "question",
          targetKind,
          targetId,
          authorName: qAuthor,
          question: qText,
          website_hp: qHp,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setQFeedback({
          type: "err",
          text: payload.error || "Не удалось отправить вопрос.",
        });
        return;
      }
      setQAuthor("");
      setQText("");
      setQFeedback({
        type: "ok",
        text:
          payload.message ||
          "Вопрос передан мастеру! Ответ появится здесь после публикации.",
      });
    } catch {
      setQFeedback({
        type: "err",
        text: "Сетевая ошибка при отправке вопроса.",
      });
    } finally {
      setQSending(false);
    }
  }

  return (
    <section
      id="engagement-section"
      className="mt-12 rounded-3xl border border-[#E4E7EC] bg-white p-5 sm:p-8 shadow-xs space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E7EC] pb-4">
        <div>
          <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#E11D48]">
            Опыт покупателей и вопросы мастеру
          </span>
          <h2 className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-[#111318]">
            Отзывы и вопросы: {targetTitle}
          </h2>
        </div>

        <div className="flex items-center gap-2 rounded-2xl bg-[#F4F5F7] p-1">
          <button
            type="button"
            onClick={() => setActiveTab("reviews")}
            aria-pressed={activeTab === "reviews"}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
              activeTab === "reviews"
                ? "bg-[#E11D48] text-white shadow-xs"
                : "text-[#111318] hover:bg-white"
            }`}
          >
            <Star className="h-4 w-4 shrink-0" />
            <span>Отзывы ({reviews.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("questions")}
            aria-pressed={activeTab === "questions"}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
              activeTab === "questions"
                ? "bg-[#111318] text-white shadow-xs"
                : "text-[#111318] hover:bg-white"
            }`}
          >
            <HelpCircle className="h-4 w-4 shrink-0" />
            <span>Вопросы ({questions.length})</span>
          </button>
        </div>
      </div>

      {activeTab === "reviews" ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#E4E7EC] bg-[#F4F5F7] p-5 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-mono-num text-4xl font-extrabold text-[#111318]">
                    {stats.count > 0 ? stats.average.toFixed(1) : "—"}
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-[#FF6A00]">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-4 w-4 ${
                          stats.average >= star - 0.3
                            ? "fill-current"
                            : "text-[#CBD5E1]"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-xs font-medium text-[#525866]">
                    На основе {stats.count} отзывов
                  </p>
                </div>

                <div className="flex-1 space-y-1.5">
                  {([5, 4, 3, 2, 1] as const).map((star) => {
                    const count = stats.distribution[star] ?? 0;
                    const pct =
                      stats.count > 0 ? Math.round((count / stats.count) * 100) : 0;
                    return (
                      <div key={star} className="flex items-center gap-2 text-xs">
                        <span className="w-4 font-mono-num font-bold text-[#111318]">
                          {star}★
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E4E7EC]">
                          <div
                            className="h-full rounded-full bg-[#FF6A00]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-6 text-right font-mono-num text-[#64748B]">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <form
              onSubmit={handleSubmitReview}
              className="rounded-2xl border border-[#E4E7EC] bg-[#F4F5F7] p-5 space-y-3.5"
            >
              <h3 className="font-display text-base font-extrabold text-[#111318]">
                Оставить отзыв
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#525866]">Оценка:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRevRating(star)}
                      aria-label={`Поставить оценку ${star} из 5`}
                      aria-pressed={revRating === star}
                      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border transition-colors ${
                        revRating >= star
                          ? "border-[#FF6A00] bg-amber-50 text-[#FF6A00]"
                          : "border-[#E4E7EC] bg-white text-[#94A3B8]"
                      }`}
                    >
                      <Star
                        className={`h-4 w-4 ${revRating >= star ? "fill-current" : ""}`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="engagement-rev-author"
                  className="mb-1 block text-xs font-bold text-[#111318]"
                >
                  Ваше имя *
                </label>
                <input
                  id="engagement-rev-author"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={revAuthor}
                  onChange={(e) => setRevAuthor(e.target.value)}
                  placeholder="Например: Мадина"
                  className="min-h-[44px] w-full rounded-xl border border-[#E4E7EC] bg-white px-3.5 text-sm text-[#111318] focus:border-[#E11D48] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="engagement-rev-pros"
                    className="mb-1 block text-xs font-bold text-[#0F766E]"
                  >
                    Достоинства
                  </label>
                  <input
                    id="engagement-rev-pros"
                    type="text"
                    maxLength={160}
                    value={revPros}
                    onChange={(e) => setRevPros(e.target.value)}
                    placeholder="Быстро, яркий принт"
                    className="min-h-[44px] w-full rounded-xl border border-[#E4E7EC] bg-white px-3 text-xs sm:text-sm text-[#111318]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="engagement-rev-cons"
                    className="mb-1 block text-xs font-bold text-[#525866]"
                  >
                    Комментарий / нюансы
                  </label>
                  <input
                    id="engagement-rev-cons"
                    type="text"
                    maxLength={160}
                    value={revCons}
                    onChange={(e) => setRevCons(e.target.value)}
                    placeholder="Не обнаружено"
                    className="min-h-[44px] w-full rounded-xl border border-[#E4E7EC] bg-white px-3 text-xs sm:text-sm text-[#111318]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="engagement-rev-text"
                  className="mb-1 block text-xs font-bold text-[#111318]"
                >
                  Впечатления *
                </label>
                <textarea
                  id="engagement-rev-text"
                  required
                  minLength={5}
                  maxLength={600}
                  rows={3}
                  value={revText}
                  onChange={(e) => setRevText(e.target.value)}
                  placeholder="Расскажите о качестве печати или подарка..."
                  className="w-full rounded-xl border border-[#E4E7EC] bg-white p-3 text-sm text-[#111318] focus:border-[#E11D48] focus:outline-none"
                />
              </div>

              <div className="hidden" aria-hidden="true">
                <input
                  type="text"
                  name="website_hp"
                  tabIndex={-1}
                  autoComplete="off"
                  value={revHp}
                  onChange={(e) => setRevHp(e.target.value)}
                />
              </div>

              {revFeedback && (
                <div
                  role="status"
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    revFeedback.type === "ok"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                      : "border-rose-300 bg-rose-50 text-rose-950"
                  }`}
                >
                  {revFeedback.text}
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-[#64748B]">
                Отправляя отзыв, вы подтверждаете{" "}
                <Link href="/consent" className="font-bold text-[#E11D48] underline">
                  согласие на обработку ПДн
                </Link>{" "}
                согласно{" "}
                <Link href="/privacy" className="font-bold text-[#0F766E] underline">
                  политике (152-ФЗ)
                </Link>
                .
              </p>

              <button
                type="submit"
                disabled={revSending}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#BE123C] disabled:opacity-50"
              >
                <Send className="h-4 w-4 shrink-0" />
                <span>{revSending ? "Отправляем..." : "Отправить отзыв"}</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {reviews.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E4E7EC] bg-[#F4F5F7] p-8 text-center text-sm text-[#525866]">
                Пока нет опубликованных отзывов об этой позиции. Станьте первым — ваш
                опыт поможет другим покупателям!
              </div>
            ) : (
              reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl border border-[#E4E7EC] bg-[#F4F5F7] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm sm:text-base font-extrabold text-[#111318]">
                        {rev.authorName}
                      </span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E]">
                          <ShieldCheck className="h-3 w-3 shrink-0" />
                          <span>Подтверждённая покупка</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-0.5 text-[#FF6A00]">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`h-3.5 w-3.5 ${
                              s <= rev.rating ? "fill-current" : "text-[#CBD5E1]"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-mono-num text-xs text-[#64748B]">
                        {new Date(rev.createdAt).toLocaleDateString("ru-RU")}
                      </span>
                    </div>
                  </div>

                  {rev.pros && (
                    <p className="text-xs sm:text-sm text-[#111318]">
                      <strong className="text-[#0F766E]">Достоинства:</strong>{" "}
                      {rev.pros}
                    </p>
                  )}
                  {rev.cons && (
                    <p className="text-xs sm:text-sm text-[#111318]">
                      <strong className="text-[#525866]">Нюансы:</strong>{" "}
                      {rev.cons}
                    </p>
                  )}

                  <p className="text-sm leading-relaxed text-[#111318]">
                    {rev.text}
                  </p>

                  {rev.adminReply && (
                    <div className="rounded-xl border border-[#E4E7EC] bg-white p-3.5 text-xs sm:text-sm">
                      <div className="flex items-center gap-1.5 font-bold text-[#E11D48]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Ответ студии «Почта Радости»</span>
                      </div>
                      <p className="mt-1 text-[#525866]">{rev.adminReply}</p>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleSubmitQuestion}
            className="lg:col-span-5 rounded-2xl border border-[#E4E7EC] bg-[#F4F5F7] p-5 space-y-3.5 self-start"
          >
            <h3 className="font-display text-base font-extrabold text-[#111318]">
              Задать вопрос мастеру студии
            </h3>
            <p className="text-xs text-[#525866]">
              Уточните детали по размеру, материалу, упаковке или подготовке фото —
              мастер ответит и опубликует ответ здесь.
            </p>

            <div>
              <label
                htmlFor="engagement-q-author"
                className="mb-1 block text-xs font-bold text-[#111318]"
              >
                Ваше имя *
              </label>
              <input
                id="engagement-q-author"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={qAuthor}
                onChange={(e) => setQAuthor(e.target.value)}
                placeholder="Тимур"
                className="min-h-[44px] w-full rounded-xl border border-[#E4E7EC] bg-white px-3.5 text-sm text-[#111318]"
              />
            </div>

            <div>
              <label
                htmlFor="engagement-q-text"
                className="mb-1 block text-xs font-bold text-[#111318]"
              >
                Ваш вопрос *
              </label>
              <textarea
                id="engagement-q-text"
                required
                minLength={5}
                maxLength={300}
                rows={3}
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                placeholder="Например: есть ли в наличии на подарочную упаковку сегодня?"
                className="w-full rounded-xl border border-[#E4E7EC] bg-white p-3 text-sm text-[#111318]"
              />
            </div>

            <div className="hidden" aria-hidden="true">
              <input
                type="text"
                name="website_hp"
                tabIndex={-1}
                autoComplete="off"
                value={qHp}
                onChange={(e) => setQHp(e.target.value)}
              />
            </div>

            {qFeedback && (
              <div
                role="status"
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  qFeedback.type === "ok"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                    : "border-rose-300 bg-rose-50 text-rose-950"
                }`}
              >
                {qFeedback.text}
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-[#64748B]">
              Отправляя вопрос, вы подтверждаете{" "}
              <Link href="/consent" className="font-bold text-[#E11D48] underline">
                согласие на обработку ПДн
              </Link>{" "}
              и{" "}
              <Link href="/privacy" className="font-bold text-[#0F766E] underline">
                политику 152-ФЗ
              </Link>
              .
            </p>

            <button
              type="submit"
              disabled={qSending}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#111318] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#E11D48] disabled:opacity-50"
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>{qSending ? "Отправляем..." : "Задать вопрос"}</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {questions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E4E7EC] bg-[#F4F5F7] p-8 text-center text-sm text-[#525866]">
                Вопросов по этой позиции пока нет. Задайте первый вопрос мастеру!
              </div>
            ) : (
              questions.map((q) => (
                <article
                  key={q.id}
                  className="rounded-2xl border border-[#E4E7EC] bg-[#F4F5F7] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                    <span className="font-bold text-[#111318]">{q.authorName}</span>
                    <span className="font-mono-num">
                      {new Date(q.createdAt).toLocaleDateString("ru-RU")}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#111318]">{q.question}</p>
                  {q.answer && (
                    <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-xs sm:text-sm">
                      <div className="font-bold text-[#0F766E]">
                        Ответ «Почты Радости»
                      </div>
                      <p className="mt-1 leading-relaxed text-[#525866]">
                        {q.answer}
                      </p>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
}
