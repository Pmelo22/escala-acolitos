"use client";

import Link from "next/link";

const WINE = "#8B2635";

interface QuickAccessCardProps {
  title: string;
  description: string;
  linkLabel: string;
  href: string;
  icon: string;
  iconBg: string;
  iconColor: string;
}

export function QuickAccessCard({
  title,
  description,
  linkLabel,
  href,
  icon,
  iconBg,
  iconColor,
}: QuickAccessCardProps) {
  return (
    <Link
      href={href}
      className="group bg-white rounded-2xl p-7 shadow-sm border border-transparent hover:border-slate-200 transition-all flex items-center justify-between gap-4"
    >
      <div className="flex-1 min-w-0">
        <h3
          className="text-xl font-black text-slate-900"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          {title}
        </h3>
        <p className="text-sm text-slate-500 mt-1 leading-snug">{description}</p>
        <span
          className="inline-flex items-center gap-1.5 mt-4 text-sm font-bold group-hover:gap-3 transition-all"
          style={{ color: WINE }}
        >
          {linkLabel}
          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </span>
      </div>
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110"
        style={{ backgroundColor: iconBg }}
      >
        <span
          className="material-symbols-outlined text-[32px]"
          style={{ color: iconColor }}
        >
          {icon}
        </span>
      </div>
    </Link>
  );
}
