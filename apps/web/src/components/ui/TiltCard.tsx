"use client";

import { useState } from "react";
import { motion } from "framer-motion";

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Tactile 3D micro-tilt card with a cursor-tracking specular rim highlight.
 */
export function TiltCard({ children, className = "", style }: TiltCardProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, x: 50, y: 50, hover: false });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 6,
      ry: (px - 0.5) * 6,
      x: px * 100,
      y: py * 100,
      hover: true,
    });
  };

  return (
    <motion.div
      onMouseMove={handleMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0, x: 50, y: 50, hover: false })}
      animate={{ rotateX: tilt.rx, rotateY: tilt.ry }}
      transition={{ type: "spring", stiffness: 260, damping: 24, mass: 0.6 }}
      style={{
        transformPerspective: 900,
        transformStyle: "preserve-3d",
        ...style,
      }}
      className={`relative overflow-hidden ${className}`}
    >
      {/* Moving specular sheen following cursor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: tilt.hover ? 1 : 0,
          background: `radial-gradient(240px circle at ${tilt.x}% ${tilt.y}%, rgba(215, 178, 142, 0.22), transparent 60%)`,
        }}
      />
      <div className="relative z-10">{children}</div>
    </motion.div>
  );
}
