import Link from "next/link";
import { ArrowLeft, Gift, Sparkles } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4 py-12 text-[#0F172A]">
      <div className="w-full max-w-lg rounded-3xl border border-[#E7E0D6] bg-white p-8 text-center shadow-sm space-y-5">
        <div className="font-mono-num text-sm font-extrabold uppercase tracking-wider text-[#E11D48]">
          Ошибка 404
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
          Такой страницы нет в каталоге
        </h1>
        <p className="text-sm sm:text-base text-[#475569]">
          Возможно, позиция перенесена или адрес введён с опечаткой. Перейдите в
          каталог готовых подарков или раздел услуг печати.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2 text-sm font-bold text-[#0F172A] hover:border-[#E11D48]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>На главную</span>
          </Link>
          <Link
            href="/catalog"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E11D48] px-4 py-2 text-sm font-bold text-white hover:bg-[#BE123C]"
          >
            <Gift className="h-4 w-4 shrink-0" />
            <span>Каталог</span>
          </Link>
          <Link
            href="/services"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-bold text-white"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>Услуги печати</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
