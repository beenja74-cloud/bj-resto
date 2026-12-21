export type SeasonalSurface = "landing" | "carta" | "both";

export interface SeasonalCampaign {
  id: string;
  label: string;
  eyebrow: string;
  title: string;
  description: string;
  accent: "coral" | "butter" | "lime" | "sky" | "lila";
  surface: SeasonalSurface;
  starts: (year: number) => Date;
  ends: (year: number) => Date;
}

const localDate = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12);
const nthWeekday = (year: number, month: number, weekday: number, nth: number) => {
  const first = localDate(year, month, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  return localDate(year, month, 1 + offset + (nth - 1) * 7);
};

function easterSunday(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return localDate(year, month, day);
}

const shifted = (date: Date, days: number) => {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
};

export const SEASONAL_CAMPAIGNS: SeasonalCampaign[] = [
  {
    id: "ano-nuevo",
    label: "Año nuevo",
    eyebrow: "Cerramos el año juntos",
    title: "Brindis, mesa y algo rico para empezar",
    description: "Revisa la carta especial y reserva tu próxima salida.",
    accent: "lila",
    surface: "both",
    starts: (year) => localDate(year, 12, 26),
    ends: (year) => localDate(year + 1, 1, 7),
  },
  {
    id: "pascua",
    label: "Pascua",
    eyebrow: "Una pausa dulce",
    title: "Sabores para compartir esta Pascua",
    description: "Descubre los favoritos de temporada antes de que se vayan.",
    accent: "butter",
    surface: "both",
    starts: (year) => shifted(easterSunday(year), -10),
    ends: (year) => shifted(easterSunday(year), 2),
  },
  {
    id: "dia-madre",
    label: "Día de la madre",
    eyebrow: "Para celebrar a mamá",
    title: "Una mesa especial para decir gracias",
    description: "Haz de la próxima visita un momento para recordar.",
    accent: "coral",
    surface: "both",
    starts: (year) => shifted(nthWeekday(year, 5, 0, 2), -14),
    ends: (year) => shifted(nthWeekday(year, 5, 0, 2), 1),
  },
  {
    id: "dia-padre",
    label: "Día del padre",
    eyebrow: "Plan de papá",
    title: "Una buena excusa para sentarse a la mesa",
    description: "Carta, conversación y un brindis a tiempo.",
    accent: "sky",
    surface: "both",
    starts: (year) => shifted(nthWeekday(year, 6, 0, 3), -12),
    ends: (year) => shifted(nthWeekday(year, 6, 0, 3), 1),
  },
  {
    id: "fiestas-patrias",
    label: "18 de septiembre",
    eyebrow: "Fiestas patrias",
    title: "Brindemos por lo nuestro",
    description: "Una carta para compartir, celebrar y volver a encontrarnos.",
    accent: "lime",
    surface: "both",
    starts: (year) => localDate(year, 9, 1),
    ends: (year) => localDate(year, 9, 21),
  },
  {
    id: "halloween",
    label: "Halloween",
    eyebrow: "Noche de disfraces",
    title: "Algo rico, algo oscuro, algo inesperado",
    description: "Ven por el ambiente y quédate por la carta.",
    accent: "lila",
    surface: "both",
    starts: (year) => localDate(year, 10, 20),
    ends: (year) => localDate(year, 11, 2),
  },
  {
    id: "cyber",
    label: "Cyber",
    eyebrow: "Sólo por pocos días",
    title: "Una buena oportunidad para volver",
    description: "Activa una campaña promocional sólo cuando el local la publique.",
    accent: "sky",
    surface: "both",
    starts: (year) => nthWeekday(year, 11, 1, 1),
    ends: (year) => shifted(nthWeekday(year, 11, 1, 1), 4),
  },
  {
    id: "navidad",
    label: "Navidad",
    eyebrow: "Temporada de encuentros",
    title: "La mesa se llena de historias",
    description: "Celebra con una carta pensada para compartir.",
    accent: "coral",
    surface: "both",
    starts: (year) => localDate(year, 12, 1),
    ends: (year) => localDate(year, 12, 25),
  },
];

export function resolveSeasonalCampaign(date = new Date()): SeasonalCampaign | null {
  const year = date.getFullYear();
  const candidates = [year - 1, year, year + 1].flatMap((candidateYear) =>
    SEASONAL_CAMPAIGNS.map((campaign) => ({ campaign, candidateYear })),
  );
  return (
    candidates
      .filter(({ campaign, candidateYear }) => {
        const start = campaign.starts(candidateYear);
        const end = campaign.ends(candidateYear);
        return date >= start && date <= end;
      })
      .sort((a, b) => b.campaign.id.localeCompare(a.campaign.id))[0]?.campaign ?? null
  );
}

export function seasonalCampaignFor(surface: SeasonalSurface, date = new Date()) {
  const campaign = resolveSeasonalCampaign(date);
  return campaign && (campaign.surface === "both" || campaign.surface === surface)
    ? campaign
    : null;
}
