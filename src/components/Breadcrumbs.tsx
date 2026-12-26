import React from "react";
import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

/**
 * Accessible breadcrumb navigation trail for multi-page store routes.
 */
export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav aria-label="Хлебные крошки" className="mb-5">
      <ol className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-[#525866]">
        <li>
          <Link
            href="/"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[#111318] transition-colors hover:bg-white hover:text-[#E11D48]"
          >
            <Home className="h-3.5 w-3.5 shrink-0" />
            <span>Главная</span>
          </Link>
        </li>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <React.Fragment key={`${item.label}-${index}`}>
              <li aria-hidden="true" className="text-[#94A3B8]">
                <ChevronRight className="h-3.5 w-3.5" />
              </li>
              <li>
                {item.href && !isLast ? (
                  <Link
                    href={item.href}
                    className="inline-flex min-h-[36px] items-center rounded-lg px-2 py-1 font-semibold text-[#111318] transition-colors hover:bg-white hover:text-[#E11D48]"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className="inline-flex min-h-[36px] items-center px-2 py-1 font-bold text-[#E11D48]"
                  >
                    {item.label}
                  </span>
                )}
              </li>
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
