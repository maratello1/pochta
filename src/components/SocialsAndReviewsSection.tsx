"use client";

import React from "react";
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
  return (
    <section
      id="socials"
      className="border-b border-[#E7E0D6] bg-white py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-14">
        <div>
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              {sectionConfig?.title ||
                "Следите за новинками и смотрите видео распаковок"}
            </h2>
            <p className="text-sm sm:text-base text-[#475569]">
              {sectionConfig?.subtitle ||
                "Свыше 30 000 подписчиков в YouTube Shorts, свежие привозы в Telegram и реальные карточки в 2ГИС и Яндекс Картах."}
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {socials.map((channel) => (
              <a
                key={channel.id}
                href={channel.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 transition-[transform,border-color,background-color,box-shadow] hover:-translate-y-0.5 hover:border-[#0F172A] hover:bg-white hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F172A] px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {channel.platform}
                    </span>
                    <ExternalLink className="h-4 w-4 text-[#64748B] transition-colors group-hover:text-[#E11D48]" />
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-[#0F172A]">
                    {channel.title}
                  </h3>
                  <p className="mt-0.5 font-mono-num text-xs font-semibold text-[#E11D48]">
                    {channel.handle}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                    {channel.description}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#E7E0D6] pt-3 text-xs">
                  <span className="font-bold text-[#0F172A]">
                    {channel.subscribers}
                  </span>
                  <span className="font-medium text-[#64748B]">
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
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                Что пишут покупатели на Яндекс Картах и в 2ГИС
              </h2>
            </div>

            <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
              <span>4.7 / 5 в 2ГИС · Живые отзывы гостей</span>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {reviews.map((review) => (
              <article
                key={review.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-5"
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
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0F172A] border border-[#E7E0D6]">
                      {review.source}
                    </span>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-[#0F172A]">
                    «{review.text}»
                  </p>
                </div>

                <div className="mt-4 border-t border-dashed border-[#E7E0D6] pt-3">
                  <div className="text-xs font-bold text-[#0F172A]">
                    {review.author}
                  </div>
                  <div className="text-[11px] text-[#475569]">
                    {review.badge} · {review.date}
                  </div>
                  <div className="mt-1.5 inline-block rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-[#E11D48]">
                    {review.serviceTag}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>

        <StudioFaqDirectory />
      </div>
    </section>
  );
}
