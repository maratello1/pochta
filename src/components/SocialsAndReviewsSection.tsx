"use client";

import React, { useState } from "react";
import { ExternalLink, Star } from "lucide-react";
import { StudioFaqDirectory } from "@/components/StudioFaqDirectory";
import type {
  CustomerReview,
  HomepageSectionConfig,
  SocialChannel,
} from "@/types/cms";

interface SocialsAndReviewsSectionProps {
  socials: SocialChannel[];
  reviews: CustomerReview[];
  sectionConfig?: HomepageSectionConfig;
}

/**
 * Displays verified social media / map directory links alongside verbatim customer reviews.
 */
export function SocialsAndReviewsSection({
  socials,
  reviews,
  sectionConfig,
}: SocialsAndReviewsSectionProps) {
  const [showAllReviews, setShowAllReviews] = useState(false);
  const displayedReviews = showAllReviews ? reviews : reviews.slice(0, 4);

  return (
    <section
      id="socials"
      className="bg-[#F4F5F7] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16">
        <div>
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-[30px] font-extrabold tracking-[-0.02em] text-[#111318]">
              {sectionConfig?.title ||
                "Следите за новинками и смотрите видео распаковок"}
            </h2>
            <p className="text-base text-[#525866]">
              {sectionConfig?.subtitle ||
                "Свыше 30 000 подписчиков в YouTube Shorts, свежие привозы в Telegram и реальные карточки в 2ГИС и Яндекс Картах."}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {socials.map((channel) => (
              <a
                key={channel.id}
                href={channel.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between rounded-2xl bg-white p-5 transition-colors hover:bg-white/80"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#525866]">
                      {channel.platform}
                    </span>
                    <ExternalLink className="h-4 w-4 text-[#525866] transition-colors group-hover:text-[#E11D48]" />
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-[#111318]">
                    {channel.title}
                  </h3>
                  <p className="mt-0.5 font-mono-num text-sm font-semibold text-[#E11D48]">
                    {channel.handle}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#525866]">
                    {channel.description}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-3 text-sm">
                  <span className="font-semibold text-[#111318]">
                    {channel.subscribers}
                  </span>
                  <span className="text-[#525866]">
                    {channel.metricsText}
                  </span>
                </div>
              </a>
            ))}
          </div>
        </div>

        <div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl sm:text-[30px] font-extrabold tracking-[-0.02em] text-[#111318]">
                Что пишут покупатели на Яндекс Картах и в 2ГИС
              </h2>
            </div>

            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111318]">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
              <span>4.7 из 5 в 2ГИС</span>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {displayedReviews.map((review) => (
              <article
                key={review.id}
                className="flex flex-col justify-between rounded-2xl bg-white p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`Оценка ${review.rating} из 5`}
                    >
                      {Array.from({ length: review.rating }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="h-4 w-4 fill-amber-500 text-amber-500"
                        />
                      ))}
                    </div>
                    <span className="text-sm font-medium text-[#525866]">
                      {review.source}
                    </span>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-[#111318]">
                    «{review.text}»
                  </p>
                </div>

                <div className="mt-4 border-t border-[#E4E7EC] pt-3">
                  <div className="text-sm font-semibold text-[#111318]">
                    {review.author}
                  </div>
                  <div className="text-sm text-[#525866]">
                    {review.date}
                  </div>
                  <div className="mt-1 text-sm font-medium text-[#E11D48]">
                    {review.serviceTag}
                  </div>
                </div>
              </article>
            ))}
          </div>

          {reviews.length > 4 && (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllReviews((prev) => !prev)}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-white px-6 text-sm font-semibold text-[#111318] transition-colors hover:bg-[#E4E7EC]"
              >
                {showAllReviews
                  ? "Скрыть часть отзывов"
                  : `Показать все отзывы (${reviews.length})`}
              </button>
            </div>
          )}
        </div>

        <StudioFaqDirectory />
      </div>
    </section>
  );
}
