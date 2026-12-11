"use client";

import { Clock, Receipt, ShieldCheck, Wallet, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

/** Calm illustrated banner: Ganga ghat at dawn. Drawn in SVG, so no photo or licence is needed. */
export function GhatIllustration({ label, className }: { label: string; className?: string }) {
  return (
    <svg viewBox="0 0 360 170" role="img" aria-label={label} className={className} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="ghat-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF7ED" />
          <stop offset="0.7" stopColor="#FDE68A" />
        </linearGradient>
        <linearGradient id="ghat-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8FB3C0" />
          <stop offset="1" stopColor="#5E8796" />
        </linearGradient>
      </defs>

      <rect width="360" height="170" fill="url(#ghat-sky)" />
      <circle cx="180" cy="86" r="58" fill="#FBBF24" opacity="0.18" />
      <circle cx="180" cy="86" r="30" fill="#F59E0B" opacity="0.85" />

      {/* Far bank: small temple spires */}
      <g fill="#B45309" opacity="0.45">
        <rect x="30" y="84" width="22" height="20" />
        <path d="M26 84 L41 62 L56 84 Z" />
        <rect x="70" y="92" width="14" height="12" />
        <path d="M68 92 L77 78 L86 92 Z" />
        <rect x="140" y="96" width="16" height="8" />
        <path d="M138 96 L148 84 L158 96 Z" />
      </g>

      {/* River */}
      <rect x="0" y="104" width="360" height="66" fill="url(#ghat-water)" />
      <g fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round">
        <path d="M30 128 q15 -5 30 0 t30 0" />
        <path d="M200 140 q15 -5 30 0 t30 0 t30 0" />
        <path d="M90 152 q15 -5 30 0 t30 0" />
      </g>

      {/* Boat */}
      <path d="M96 138 H142 L134 148 H104 Z" fill="#92400E" />
      <path d="M118 138 V118 L134 136 Z" fill="#FFF7ED" />

      {/* Ghat steps on the right */}
      <path d="M232 104 H360 V170 H200 Z" fill="#D6D3D1" />
      <path d="M244 116 H360 M256 128 H360 M268 140 H360 M280 152 H360" stroke="#A8A29E" strokeWidth="2" />

      {/* Temple on the ghat */}
      <rect x="282" y="72" width="36" height="32" fill="#92400E" />
      <path d="M278 72 L300 46 L322 72 Z" fill="#92400E" />

      {/* Diya (oil lamp) with flame */}
      <ellipse cx="244" cy="118" rx="6" ry="3" fill="#B45309" />
      <path d="M244 116 q-4 -8 0 -12 q4 4 0 12 Z" fill="#FBBF24" />
    </svg>
  );
}

type TrustKey = "trust.phone" | "trust.phoneOff" | "trust.noPayment" | "trust.callback" | "trust.pricing";

const TRUST_ITEMS: { key: TrustKey; icon: LucideIcon }[] = [
  { key: "trust.phone", icon: ShieldCheck },
  { key: "trust.noPayment", icon: Wallet },
  { key: "trust.callback", icon: Clock },
  { key: "trust.pricing", icon: Receipt },
];

export function HeroBanner({ otpRequired }: { otpRequired: boolean }) {
  const { t } = useLanguage();
  const items = TRUST_ITEMS.map((item) =>
    item.key === "trust.phone" && !otpRequired ? { ...item, key: "trust.phoneOff" as TrustKey } : item,
  );
  return (
    <section className="card overflow-hidden">
      <GhatIllustration label={t("hero.alt")} className="block h-36 w-full sm:h-44" />
      <div className="p-5">
        <h2 className="text-xl font-semibold leading-snug tracking-tight text-ink">{t("hero.tagline")}</h2>
        <p className="mt-1 text-sm text-muted">{t("hero.sub")}</p>
        <ul className="mt-4 grid grid-cols-2 gap-2">
          {items.map(({ key, icon: Icon }) => (
            <li
              key={key}
              className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2.5 text-xs font-medium leading-tight text-ink"
            >
              <Icon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              {t(key)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
