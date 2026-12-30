"use client";

import { BRAND_CONFIG } from "@aarogita/shared";
import { useTheme } from "./ThemeProvider";

interface BrandMarkProps {
  compact?: boolean;
  subtitle?: string;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  const { theme } = useTheme();

  if (compact) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={BRAND_CONFIG.assets.logoMarkPath ?? "/images/logo-square.png"}
        alt={BRAND_CONFIG.name}
        className="h-8 w-8 shrink-0 object-contain"
      />
    );
  }

  if (theme === "midnight") {
    return (
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/10 ring-1 ring-emerald-300/20">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-square.png"
            alt={BRAND_CONFIG.name}
            className="h-6 w-6 object-contain brightness-125"
          />
        </div>
        <span className="font-display text-[15px] font-semibold tracking-[0.18em] text-[#F1F5F3]">
          AAROGITA
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND_CONFIG.assets.logoFullPath ?? "/images/logo-horizontal.png"}
        alt={BRAND_CONFIG.name}
        className="h-9 w-auto max-w-[190px] object-contain object-left"
      />
    </div>
  );
}
