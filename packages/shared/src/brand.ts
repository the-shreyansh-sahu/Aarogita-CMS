/**
 * Centralized Brand Configuration
 */
export const BRAND_CONFIG = {
  name: "Aarogita",
  subtitle: "Root Cause Diagnostics. Holistic Healing.",
  tagline: "Calm clinical precision across every branch.",
  description:
    "Unified patient journeys, DPDP-compliant consent ledgers, and branch-wise GST billing in one workspace.",
  legalEntityName: "Aarogita Health & Wellness Pvt. Ltd.",
  supportEmail: "support@aarogita.in",
  websiteUrl: "https://aarogita.in",
  assets: {
    logoMarkPath: "/images/logo-square.png" as string | null,
    logoFullPath: "/images/logo-horizontal.png" as string | null,
    logoInversePath: null as string | null,
    faviconPath: "/images/logo-square.png" as string | null,
    defaultSignaturePath: null as string | null,
  },
  colors: {
    primary: "#0C4452",
    primaryHover: "#09343F",
    secondary: "#E8F0ED",
    brass: "#B07D4F",
    surface: "#F5F6F3",
    ink: "#141A19",
    mutedInk: "#46504E",
    subtleInk: "#6E7876",
    border: "#E4E7E2",
    privateNoteBg: "#FCF6D9",
    privateNoteInk: "#4A3107",
  },
  locale: {
    currency: "INR",
    currencySymbol: "₹",
    timezone: "Asia/Kolkata",
    countryCode: "+91",
    dateFormat: "dd/MM/yyyy",
  },
} as const;

export type BrandConfig = typeof BRAND_CONFIG;
