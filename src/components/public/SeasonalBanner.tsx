import { ArrowRight, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { seasonalCampaignFor, type SeasonalSurface } from "@/lib/seasonal-content";

const accentClass = {
  coral: "seasonal-banner--coral",
  butter: "seasonal-banner--butter",
  lime: "seasonal-banner--lime",
  sky: "seasonal-banner--sky",
  lila: "seasonal-banner--lila",
} as const;

export function SeasonalBanner({
  surface,
  slug,
  compact = false,
  showAction = true,
  showIcon = true,
  className = "",
}: {
  surface: SeasonalSurface;
  slug?: string;
  compact?: boolean;
  showAction?: boolean;
  showIcon?: boolean;
  className?: string;
}) {
  const campaign = seasonalCampaignFor(surface);
  if (!campaign) return null;

  return (
    <aside
      className={`seasonal-banner ${accentClass[campaign.accent]} ${compact ? "seasonal-banner--compact" : ""} ${className}`}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-8">
        {showIcon && (
          <span className="seasonal-banner__icon" aria-hidden>
            <Sparkles className="size-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="seasonal-banner__eyebrow">
            {campaign.eyebrow} · {campaign.label}
          </p>
          <p className="seasonal-banner__title">{campaign.title}</p>
          {!compact && <p className="seasonal-banner__description">{campaign.description}</p>}
        </div>
        {showAction && slug && !(compact && surface === "carta") ? (
          <Link
            to="/carta/$sucursal"
            params={{ sucursal: slug }}
            className="seasonal-banner__action"
          >
            Ver carta <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : showAction && !slug ? (
          <Link to="/carta" className="seasonal-banner__action">
            Explorar <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : null}
      </div>
    </aside>
  );
}
