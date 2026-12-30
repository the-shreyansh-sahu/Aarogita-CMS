"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type AarogitaTheme = "morning" | "midnight";

interface ThemeContextValue {
  theme: AarogitaTheme;
  toggleTheme: () => void;
  setTheme: (next: AarogitaTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AarogitaTheme>("morning");

  useEffect(() => {
    const saved = window.localStorage.getItem("aarogita_theme") as AarogitaTheme | null;
    const initial: AarogitaTheme = saved === "midnight" ? "midnight" : "morning";
    setThemeState(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);

  const setTheme = (next: AarogitaTheme) => {
    setThemeState(next);
    document.documentElement.setAttribute("data-theme", next);
    window.localStorage.setItem("aarogita_theme", next);
  };

  const toggleTheme = () => setTheme(theme === "morning" ? "midnight" : "morning");

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: "morning" as AarogitaTheme,
      toggleTheme: () => undefined,
      setTheme: () => undefined,
    };
  }
  return ctx;
}
