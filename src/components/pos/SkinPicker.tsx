import { Check, LoaderCircle, Palette } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SKINS, useSkin } from "@/lib/use-skin";

export function SkinPicker({ className }: { className?: string }) {
  const { skin, setSkin, mounted, saveState } = useSkin();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Cambiar estilo visual"
          title="Estilo visual"
          className={[
            "inline-flex shrink-0 items-center justify-center",
            "rounded-lg border-2 border-ink bg-card p-1.5",
            "text-ink transition-colors hover:bg-ink/5",
            className,
          ].join(" ")}
        >
          {saveState === "saving" ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <Palette className="size-4" aria-hidden />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 border-2 border-ink">
        <DropdownMenuLabel className="text-xs uppercase tracking-wide text-ink/50">
          Estilo visual
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {SKINS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onSelect={() => setSkin(option.value)}
            className="flex items-start gap-2"
          >
            <span className="mt-0.5 size-4 shrink-0">
              {mounted && skin === option.value ? <Check className="size-4" /> : null}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{option.label}</span>
              <span className="block text-[11px] leading-snug text-ink/60">{option.hint}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
      {saveState === "error" && (
        <span className="absolute right-2 top-full z-20 mt-1 whitespace-nowrap rounded-lg border-2 border-coral bg-card px-2 py-1 text-[10px] font-semibold text-coral">
          No se guardó; se restauró el estilo anterior
        </span>
      )}
    </DropdownMenu>
  );
}
