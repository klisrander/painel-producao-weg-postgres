"use client";
import type { T } from "./panel";

export function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    dashboard: "M3 17l6-6 4 3 8-10M3 3v18h18",
    board: "M3 4h18v16H3zM3 9h18M9 9v11M15 9v11",
    production: "M4 20V9l5 3V7l5 3V4h6v16zM7 16h1m4 0h1m4 0h1",
    stops:
      "M9 4h6M12 8v5l3 2M5 7l2-2M19 7l-2-2M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    targets: "M20 12a8 8 0 1 1-8-8m4 8a4 4 0 1 1-4-4m0 4 8-8m-4 0h4v4",
    plans: "M4 19h16M6 15l4-4 4 2 5-8M16 5h3v3",
    settings: "M4 7h16M4 17h16M9 4v6M15 14v6",
    email: "M3 5h18v14H3zM3 6l9 7 9-7",
    audit: "M6 3h9l4 4v14H6zM10 11h5M10 15h5M14 3v5h5",
    access: "M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6",
    help: "M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4M12 17h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
    menu: "M4 6h16M4 12h16M4 18h16",
  };
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] || paths.board} />
    </svg>
  );
}

export function MotorAnimation({ t }: { t: T }) {
  return (
    <picture className="motor">
      <source
        media="(prefers-reduced-motion: reduce)"
        srcSet="/brand/weg-motor-poster.webp"
      />
      <img
        src="/brand/weg-motor-animation.webp"
        alt={t("motorDescription")}
        width="480"
        height="270"
        decoding="async"
      />
    </picture>
  );
}
