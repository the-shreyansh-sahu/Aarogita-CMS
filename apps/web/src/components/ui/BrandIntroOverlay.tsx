"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BRAND_CONFIG } from "@aarogita/shared";

/** Plays once on every fresh website open/reload (never replays on tab clicks). */
let introShownThisLoad = false;

export function BrandIntroOverlay() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (introShownThisLoad) return;

    setVisible(true);
    const timer = window.setTimeout(() => {
      introShownThisLoad = true;
      setVisible(false);
    }, 1350);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => {
            introShownThisLoad = true;
            setVisible(false);
          }}
          className="fixed inset-0 z-[9999] flex cursor-pointer flex-col items-center justify-center bg-[#06181D] text-white"
        >
          <svg width="78" height="78" viewBox="0 0 80 80" fill="none" className="mb-5">
            <motion.path
              d="M40 8 L22 52 C14 50 6 44 10 35 C15 24 31 32 40 42 C49 32 65 24 70 35 C74 44 66 50 58 52 L40 8 Z"
              stroke="url(#aarogitaIntroGrad)"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0, opacity: 0.4 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.path
              d="M40 42 C30 50 30 62 40 72 C50 62 50 50 40 42 Z"
              stroke="#1E9E7A"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.6, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.circle
              cx="40"
              cy="28"
              r="4.2"
              stroke="#D7B28E"
              strokeWidth="2.2"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.35, delay: 0.38 }}
            />
            <defs>
              <linearGradient id="aarogitaIntroGrad" x1="8" y1="8" x2="72" y2="56">
                <stop stopColor="#1E9E7A" />
                <stop offset="1" stopColor="#D7B28E" />
              </linearGradient>
            </defs>
          </svg>

          <motion.div
            initial={{ opacity: 0, y: 8, letterSpacing: "0.28em" }}
            animate={{ opacity: 1, y: 0, letterSpacing: "0.22em" }}
            transition={{ duration: 0.5, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="font-display text-[17px] font-semibold text-white"
          >
            {BRAND_CONFIG.name.toUpperCase()}
          </motion.div>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.7 }}
            transition={{ duration: 0.45, delay: 0.5 }}
            className="mt-1.5 font-serif text-[15px] italic text-[#D7B28E]"
          >
            {BRAND_CONFIG.subtitle}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
