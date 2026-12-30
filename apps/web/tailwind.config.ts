import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        "botanical-teal": "#0C4452",
        "botanical-teal-hover": "#09343F",
        "botanical-deep": "#072831",
        "soft-sage": "#E8F0ED",
        "soft-sage-strong": "#D7E4DF",
        "warm-brass": "#B07D4F",
        "warm-brass-soft": "#F6EFE7",
        "warm-alabaster": "#F5F6F3",
        "surface-variant": "#EFF1EC",
        "charcoal-ink": "#141A19",
        "slate-gray": "#46504E",
        "muted-gray": "#6E7876",
        "hairline-border": "#E4E7E2",
        "note-surface": "#FCF6D9",
        "on-note-surface": "#4A3107",
        info: {
          DEFAULT: "#0053DB",
          container: "#E3EBFF",
          ink: "#001B52",
        },
        warning: {
          DEFAULT: "#9A5200",
          container: "#FDE8D2",
          ink: "#3D1E00",
        },
        success: {
          DEFAULT: "#0B6E4F",
          container: "#D9F5E8",
          ink: "#032B1E",
        },
        error: {
          DEFAULT: "#B4193E",
          container: "#FCE4E9",
          ink: "#4A0717",
        },
      },
      fontFamily: {
        serif: ["var(--font-instrument-serif)", "Georgia", "serif"],
        display: ["var(--font-plus-jakarta)", "sans-serif"],
        body: ["var(--font-instrument-sans)", "sans-serif"],
        mono: ["var(--font-source-code-pro)", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(12, 68, 82, 0.04), 0 8px 24px -14px rgba(12, 68, 82, 0.09)",
        elevated: "0 12px 40px -16px rgba(12, 68, 82, 0.16), 0 2px 6px rgba(12, 68, 82, 0.04)",
        glass: "0 24px 60px -24px rgba(7, 40, 49, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.7)",
      },
      borderRadius: {
        sm: "6px",
        DEFAULT: "10px",
        md: "12px",
        lg: "16px",
        xl: "22px",
        "2xl": "28px",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        shimmer: "shimmer 1.8s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
