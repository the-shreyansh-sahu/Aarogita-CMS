"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "../ThemeProvider";

/**
 * Featherlight 60fps fluid-silk ambient backdrop that drifts like sunlit
 * botanical caustics and gently leans toward the cursor.
 */
export function LiquidAuroraCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    const onMove = (e: MouseEvent) => {
      pointer.tx = e.clientX / Math.max(1, width);
      pointer.ty = e.clientY / Math.max(1, height);
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("mousemove", onMove, { passive: true });

    let t = 0;
    const render = () => {
      t += 0.0045;
      pointer.x += (pointer.tx - pointer.x) * 0.03;
      pointer.y += (pointer.ty - pointer.y) * 0.03;

      const isNight = themeRef.current === "midnight";
      ctx.fillStyle = isNight ? "#041014" : "#E7EAE4";
      ctx.fillRect(0, 0, width, height);

      const orbs = isNight
        ? [
            { x: 0.22 + Math.sin(t) * 0.08 + (pointer.x - 0.5) * 0.08, y: 0.25 + Math.cos(t * 0.9) * 0.07, r: 0.48, color: "rgba(20, 148, 122, 0.36)" },
            { x: 0.78 + Math.cos(t * 0.8) * 0.08 - (pointer.x - 0.5) * 0.06, y: 0.72 + Math.sin(t * 1.1) * 0.08, r: 0.44, color: "rgba(215, 178, 142, 0.20)" },
            { x: 0.52 + Math.sin(t * 0.6) * 0.1 + (pointer.x - 0.5) * 0.1, y: 0.48 + Math.cos(t * 0.7) * 0.1 + (pointer.y - 0.5) * 0.08, r: 0.42, color: "rgba(12, 86, 102, 0.42)" },
          ]
        : [
            { x: 0.2 + Math.sin(t) * 0.08 + (pointer.x - 0.5) * 0.09, y: 0.22 + Math.cos(t * 0.9) * 0.07, r: 0.5, color: "rgba(32, 152, 126, 0.32)" },
            { x: 0.8 + Math.cos(t * 0.8) * 0.08 - (pointer.x - 0.5) * 0.07, y: 0.74 + Math.sin(t * 1.1) * 0.08, r: 0.46, color: "rgba(215, 166, 114, 0.38)" },
            { x: 0.5 + Math.sin(t * 0.6) * 0.1 + (pointer.x - 0.5) * 0.11, y: 0.5 + Math.cos(t * 0.7) * 0.09 + (pointer.y - 0.5) * 0.09, r: 0.44, color: "rgba(52, 142, 152, 0.26)" },
          ];

      for (const orb of orbs) {
        const cx = orb.x * width;
        const cy = orb.y * height;
        const rad = orb.r * Math.max(width, height);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        grad.addColorStop(0, orb.color);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
