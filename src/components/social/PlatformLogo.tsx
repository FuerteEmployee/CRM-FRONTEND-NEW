import React, { useEffect, useId, useState } from "react";
import { Globe } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Coloured brand logos for the social platforms, drawn as inline SVG so they
 * work offline and need no external URLs or extra packages.
 */

export const PLATFORM_BRAND: Record<string, { label: string; color: string }> = {
  facebook: { label: "Facebook", color: "#1877F2" },
  instagram: { label: "Instagram", color: "#E1306C" },
  linkedin: { label: "LinkedIn", color: "#0A66C2" },
  youtube: { label: "YouTube", color: "#FF0000" },
};

export const platformLabel = (platform?: string | null) =>
  (platform && PLATFORM_BRAND[platform]?.label) || (platform ? platform.charAt(0).toUpperCase() + platform.slice(1) : "Unknown");

export const platformColor = (platform?: string | null) =>
  (platform && PLATFORM_BRAND[platform]?.color) || "#64748b";

type LogoVariant = "color" | "mono";

interface PlatformLogoProps {
  platform: string;
  /** Pixel size of the (square) logo. Default 20. */
  size?: number;
  /** "color" = official brand colours (default); "mono" = single colour using currentColor. */
  variant?: LogoVariant;
  className?: string;
  /** Hide from screen readers when the platform name is already written next to the logo. */
  decorative?: boolean;
}

export function PlatformLogo({ platform, size = 20, variant = "color", className, decorative = false }: PlatformLogoProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const key = String(platform || "").toLowerCase();
  const label = platformLabel(key);
  const mono = variant === "mono";

  const a11y = decorative
    ? { "aria-hidden": true as const, focusable: "false" as const }
    : { role: "img", "aria-label": label };

  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    xmlns: "http://www.w3.org/2000/svg",
    className: cn("shrink-0 inline-block align-middle", className),
    "data-platform": key,
    ...a11y,
  };

  switch (key) {
    case "facebook":
      return (
        <svg {...common}>
          {!decorative && <title>{label}</title>}
          <defs>
            <clipPath id={`fb-${uid}`}>
              <circle cx="12" cy="12" r="12" />
            </clipPath>
          </defs>
          <circle cx="12" cy="12" r="12" fill={mono ? "currentColor" : "#1877F2"} />
          <path
            clipPath={`url(#fb-${uid})`}
            fill="#fff"
            d="M16.67 15.47 17.2 12h-3.33V9.75c0-.95.47-1.88 1.95-1.88h1.51V4.92s-1.37-.23-2.68-.23c-2.74 0-4.53 1.66-4.53 4.66V12H7.08v3.47h3.04V24h3.75v-8.53h2.8Z"
          />
        </svg>
      );
    case "instagram":
      return (
        <svg {...common}>
          {!decorative && <title>{label}</title>}
          <defs>
            <radialGradient id={`ig-${uid}`} cx="0.3" cy="1.07" r="1.5">
              <stop offset="0" stopColor="#FDF497" />
              <stop offset="0.05" stopColor="#FDF497" />
              <stop offset="0.45" stopColor="#FD5949" />
              <stop offset="0.6" stopColor="#D6249F" />
              <stop offset="0.9" stopColor="#285AEB" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="24" height="24" rx="6.5" fill={mono ? "currentColor" : `url(#ig-${uid})`} />
          <rect x="5.5" y="5.5" width="13" height="13" rx="3.8" fill="none" stroke="#fff" strokeWidth="1.7" />
          <circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" strokeWidth="1.7" />
          <circle cx="15.9" cy="8.1" r="0.95" fill="#fff" />
        </svg>
      );
    case "linkedin":
      return (
        <svg {...common}>
          {!decorative && <title>{label}</title>}
          <rect x="0" y="0" width="24" height="24" rx="4" fill={mono ? "currentColor" : "#0A66C2"} />
          <circle cx="7.1" cy="7.2" r="1.85" fill="#fff" />
          <rect x="5.5" y="9.7" width="3.2" height="9.3" fill="#fff" />
          <path
            fill="#fff"
            d="M10.7 9.7h3.07v1.27h.04c.43-.81 1.47-1.47 3.03-1.47 3.24 0 3.66 2.04 3.66 4.68V19h-3.2v-4.24c0-1.01-.02-2.31-1.41-2.31-1.41 0-1.98 1.1-1.98 2.24V19H10.7V9.7Z"
          />
        </svg>
      );
    case "youtube":
      return (
        <svg {...common}>
          {!decorative && <title>{label}</title>}
          <rect x="0.5" y="4.5" width="23" height="15" rx="4.5" fill={mono ? "currentColor" : "#FF0000"} />
          <path fill="#fff" d="M9.75 8.6v6.8L15.6 12z" />
        </svg>
      );
    default:
      return (
        <span
          className={cn("inline-flex shrink-0 items-center justify-center text-muted-foreground", className)}
          style={{ width: size, height: size }}
          data-platform={key || "unknown"}
          {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
        >
          <Globe style={{ width: size, height: size }} aria-hidden />
        </span>
      );
  }
}

/**
 * Account / page picture with the platform logo overlaid at the bottom-right.
 * Falls back to the plain platform logo when there is no picture or it fails to load.
 */
export function SocialAccountAvatar({
  platform,
  src,
  name,
  size = 44,
  className,
}: {
  platform: string;
  src?: string | null;
  name?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  const showImage = !!src && !failed;
  const badge = Math.max(14, Math.round(size * 0.42));

  return (
    <div
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
      data-testid="social-account-avatar"
    >
      {showImage ? (
        <>
          <img
            src={src!}
            alt={name ? `${name} profile picture` : "Account profile picture"}
            className="h-full w-full rounded-full object-cover border bg-muted"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
          />
          <span
            className="absolute -bottom-0.5 -right-0.5 rounded-full bg-background p-[2px] shadow-sm"
            style={{ lineHeight: 0 }}
          >
            <PlatformLogo platform={platform} size={badge} />
          </span>
        </>
      ) : (
        <span className="flex h-full w-full items-center justify-center rounded-full bg-muted/60 border">
          <PlatformLogo platform={platform} size={Math.round(size * 0.62)} />
        </span>
      )}
    </div>
  );
}
