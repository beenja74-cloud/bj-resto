import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

type BlobAvatarProps = {
  seed: string;
  label: string;
  role?: "guest" | "waiter";
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
};

const palettes = [
  { body: "#ff8d70", shadow: "#d84f47", face: "#fff7ed", accent: "#1f2937" },
  { body: "#f6c453", shadow: "#d28b27", face: "#fffaf0", accent: "#233044" },
  { body: "#9ddc68", shadow: "#5f9d48", face: "#f6ffe9", accent: "#213b2a" },
  { body: "#74c7e8", shadow: "#428cb9", face: "#effaff", accent: "#17344a" },
  { body: "#c7a1ee", shadow: "#8558b5", face: "#fbf4ff", accent: "#322246" },
  { body: "#f49ac4", shadow: "#ba547f", face: "#fff4fa", accent: "#43243a" },
] as const;

const blobs = [
  "M16 5.5C22.6 2.8 31.7 5 34.3 12.2c2.8 7.8-1.4 16.6-7.8 21.3-6.2 4.5-15.4 1.3-20-5.3C.7 21.4 4.8 10.1 16 5.5Z",
  "M11.1 7.2C17.8 1.8 28.4 4.3 33 10.8c4.8 6.8 1 16.8-5.5 21.1-6.6 4.4-17.1 1.7-21.8-5.2C1.2 19.7 4.7 12.3 11.1 7.2Z",
  "M8 10.2C12.8 3.8 23.6 2.6 30.2 7c6.9 4.6 7.8 14.6 3.2 21.3-4.8 7.1-16.8 8-23 2.3C4.5 25.2 3.5 16.1 8 10.2Z",
  "M7.2 13C9.2 5.9 18.6 2.3 26 5.4c7.7 3.2 10.1 12.6 6.2 19.5-3.9 7-13.7 8.9-20.3 4.5C5.8 25.9 5 20.4 7.2 13Z",
] as const;

const sizes = {
  xs: { shell: "size-5", view: "size-5", text: "text-[6px]", ring: "ring-1" },
  sm: { shell: "size-7", view: "size-7", text: "text-[8px]", ring: "ring-2" },
  md: { shell: "size-10", view: "size-10", text: "text-[10px]", ring: "ring-2" },
  lg: { shell: "size-14", view: "size-14", text: "text-xs", ring: "ring-2" },
} as const;

function hashSeed(seed: string) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

/**
 * Avatar local, rápido y sin red: el mismo seed siempre produce la misma
 * combinación de blob, color, ojos y accesorio. Sirve como Blobatar sin
 * depender de un servicio externo ni enviar nombres fuera del POS.
 */
export function BlobAvatar({
  seed,
  label,
  role = "guest",
  size = "md",
  className,
}: BlobAvatarProps) {
  const hash = hashSeed(seed);
  const palette = palettes[hash % palettes.length]!;
  const blob = blobs[Math.floor(hash / 7) % blobs.length];
  const wink = hash % 5 === 0;
  const glasses = role === "waiter" && hash % 3 === 0;
  const style = sizes[size];
  const initials = label
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");

  const cssVars = {
    "--blob-body": palette.body,
    "--blob-shadow": palette.shadow,
    "--blob-face": palette.face,
    "--blob-accent": palette.accent,
  } as CSSProperties;

  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--blob-face)] ring-[var(--blob-accent)]",
        style.shell,
        style.ring,
        className,
      )}
      style={cssVars}
      title={label}
      aria-label={label}
      role="img"
    >
      <svg viewBox="0 0 40 40" className={cn("absolute inset-0", style.view)} aria-hidden="true">
        <path d={blob} fill="var(--blob-shadow)" transform="translate(1 1)" />
        <path d={blob} fill="var(--blob-body)" />
        <path
          d="M9 9c4-5 12-6 17-3"
          fill="none"
          stroke="var(--blob-face)"
          strokeLinecap="round"
          strokeWidth="2"
          opacity=".65"
        />
        <circle cx="14" cy="18" r="2" fill="var(--blob-accent)" />
        {wink ? (
          <path
            d="M24 18c1.5 1.4 3 1.4 4.5 0"
            fill="none"
            stroke="var(--blob-accent)"
            strokeLinecap="round"
            strokeWidth="1.8"
          />
        ) : (
          <circle cx="26" cy="18" r="2" fill="var(--blob-accent)" />
        )}
        <path
          d="M16 25c2.7 2 5.5 2 8.2 0"
          fill="none"
          stroke="var(--blob-accent)"
          strokeLinecap="round"
          strokeWidth="1.8"
        />
        {glasses && (
          <path
            d="M10.5 17.5h7l-1 4h-5.2l-.8-4Zm12 0h7l-.8 4h-5.2l-1-4ZM17.5 18h5"
            fill="none"
            stroke="var(--blob-accent)"
            strokeLinejoin="round"
            strokeWidth="1.1"
          />
        )}
        {role === "waiter" && (
          <path
            d="M10 10c2-5 16-5 19 0-3-1.2-5-.6-7.8-1.2C18 10 14 11 10 10Z"
            fill="var(--blob-accent)"
          />
        )}
      </svg>
      <span
        className={cn("relative z-10 font-display font-bold opacity-0", style.text)}
        aria-hidden="true"
      >
        {initials}
      </span>
    </span>
  );
}
